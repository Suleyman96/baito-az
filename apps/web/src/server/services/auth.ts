import "server-only";
import bcrypt from "bcryptjs";
import { legal } from "@/config/legal";
import { Prisma } from "@/generated/prisma/client";
import { parseIdentifier } from "@/lib/auth/validation";
import { companyNameKey } from "@/lib/company-name";
import { db } from "@/lib/db";
import { byNumber, numberTaken } from "./numbers";
import { checkLimits, clearLimit, giveBack } from "./rate-limit";
import { fail, failForm, ok, type Client, type Result } from "./result";
import { createSession, newSession, type Device, type NewSession } from "./sessions";

// Compared against when no user matches, so a wrong login takes as long as a wrong password
const DUMMY_HASH = bcrypt.hashSync("dummy-password", 10);

/** Already checked and normalized (registerSchema on the website, registerBodySchema in the API) */
export type RegisterInput = {
  role: "SEEKER" | "EMPLOYER";
  name: string;
  email?: string | null;
  phone?: string | null;
  /** When it is not the contact number; of any country */
  whatsappPhone?: string | null;
  password: string;
  /** Employers only; empty for a private person */
  companyName?: string | null;
};
type TakenKey = "emailTaken" | "phoneTaken" | "companyNameTaken";
export type LoggedIn = { userId: string; session: NewSession };

/** Creates the account and logs it in. The caller has made sure that the terms were accepted. */
export async function register(input: RegisterInput, device: Device, client: Client): Promise<Result<LoggedIn, TakenKey | "tooManyRequests">> {
  const { role, name, password } = input;
  const email = input.email || null;
  const phone = input.phone || null;
  const whatsappPhone = (input.whatsappPhone !== phone && input.whatsappPhone) || null;
  const companyName = role === "EMPLOYER" ? input.companyName || null : null;
  // A real company name is registered once; private persons (no company name) are not compared
  const nameKey = companyName ? companyNameKey(companyName) : null;

  // Before the duplicates are looked up: their errors tell which emails and phones are registered
  const limited = await checkLimits([["registerIp", client.ip], ["registerAccount", email], ["registerAccount", phone], ["registerAccount", whatsappPhone]], "tooManyRequests");
  if (limited) return limited;

  // Every duplicate at once, so the form can show them together (the unique constraints below still
  // decide if two sign-ups race)
  const [emailUser, phoneUsed, whatsappUsed, company] = await Promise.all([
    email ? db.user.findUnique({ where: { email }, select: { id: true } }) : null,
    numberTaken(phone),
    numberTaken(whatsappPhone),
    nameKey ? db.company.findUnique({ where: { nameKey }, select: { id: true } }) : null,
  ]);
  const taken: Partial<Record<string, TakenKey>> = {
    ...(emailUser ? { email: "emailTaken" } : {}),
    ...(phoneUsed ? { phone: "phoneTaken" } : {}),
    ...(whatsappUsed ? { whatsappPhone: "phoneTaken" } : {}),
    ...(company ? { companyName: "companyNameTaken" } : {}),
  };
  if (Object.keys(taken).length) return fail("CONFLICT", taken);

  const passwordHash = await bcrypt.hash(password, 10);
  const { session, row } = newSession(device);
  try {
    const user = await db.user.create({
      data: {
        role,
        name,
        email,
        phone,
        whatsappPhone,
        passwordHash,
        // Proof of consent: when, and to which version of the texts
        termsAcceptedAt: new Date(),
        termsVersion: legal.version,
        // Private persons post under their own name
        company: role === "EMPLOYER" ? { create: { name: companyName ?? name, nameKey, phone } } : undefined,
        sessions: { create: row },
      },
      select: { id: true },
    });
    return ok({ userId: user.id, session });
  } catch (e) {
    // Unique constraint: this email, phone or company name was registered meanwhile
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const target = JSON.stringify(e.meta ?? {});
      if (target.includes("nameKey")) return fail("CONFLICT", { companyName: "companyNameTaken" });
      if (target.includes("whatsappPhone")) return fail("CONFLICT", { whatsappPhone: "phoneTaken" });
      return target.includes("phone") ? fail("CONFLICT", { phone: "phoneTaken" }) : fail("CONFLICT", { email: "emailTaken" });
    }
    throw e;
  }
}

/** Logs in with an email, a mobile number or the number of a WhatsApp. */
export async function logIn(
  { identifier, password }: { identifier: string; password: string },
  device: Device,
  client: Client,
): Promise<Result<LoggedIn, "invalidCredentials" | "tooManyAttempts" | "blocked" | "adminsUseWebsite">> {
  // PostgreSQL text cannot hold a zero character, so no account has one
  const where = identifier.includes("\0") ? null : parseIdentifier(identifier);
  // Counted per normalized email or phone, so "050..." and "+99450..." share one limit
  const account = where ? ("email" in where ? where.email : where.phone) : identifier.toLowerCase();
  // Counted for unknown accounts too, so the answer does not reveal which accounts exist
  const limited = await checkLimits([["loginIp", client.ip], ["loginAccount", account]], "tooManyAttempts");
  if (limited) return limited;

  const user = where ? await db.user.findFirst({ where: "email" in where ? where : byNumber(where.phone), select: { id: true, role: true, passwordHash: true, blockedAt: true, deletedAt: true } }) : null;
  const correct = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  // Same answer for unknown account and wrong password, so accounts cannot be probed
  if (!user || !correct || user.deletedAt) return failForm("UNAUTHENTICATED", "invalidCredentials");

  await Promise.all([clearLimit("loginAccount", account), giveBack("loginIp", client.ip)]);
  // Told only after a correct password, so this does not reveal which accounts exist
  if (user.blockedAt) return failForm("FORBIDDEN", "blocked");
  if (user.role === "ADMIN" && device.kind === "MOBILE") return failForm("FORBIDDEN", "adminsUseWebsite");
  return ok({ userId: user.id, session: await createSession(user.id, device) });
}
