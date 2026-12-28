import { createHmac, randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/whatsapp/route";
import { getDictionary } from "@/i18n/dictionaries";
import { updateAccount, updateCompany, updateWhatsApp } from "@/lib/auth/account-actions";
import { login, register } from "@/lib/auth/actions";
import { confirmPhone, resetWithCode } from "@/lib/auth/phone-code-actions";
import { db } from "@/lib/db";
import { softDeleteUser } from "@/server/services/account-deletion";
import { getCompany } from "@/server/services/companies";
import { LIMITS, limitKey } from "@/server/services/rate-limit";
import { createEmployer, createSeeker, PASSWORD } from "./data";
import { actAs, afterResponse, form, redirectOf } from "./request";

// No message leaves the tests: what the site would send to Meta is caught here
const sent: { to: string; text: string }[] = [];
beforeEach(async () => {
  sent.length = 0;
  await db.rateLimit.deleteMany();
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const { to, text } = JSON.parse(String(init.body));
    sent.push({ to, text: text.body });
    return Response.json({});
  });
});
afterEach(async () => {
  vi.unstubAllGlobals();
  // The accounts these tests sign up themselves
  await db.user.deleteMany({ where: { name: SIGNED_UP } });
});

const SIGNED_UP = "Whatsapp Signer";
const digits = (length: number) => Array.from({ length }, () => Math.floor(Math.random() * 10)).join("");
const abroad = () => `+90532${digits(7)}`;
const local = () => `+99455${2 + Math.floor(Math.random() * 7)}${digits(6)}`;
const ready = getDictionary("en").phoneCode;
const user = (id: string) => db.user.findUniqueOrThrow({ where: { id } });

/** Writes to us from this number and returns the code of the answer, if there is one */
async function askForCode(number: string) {
  const message = { id: `wamid.${randomUUID()}`, from: number.slice(1), timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: ready.message } };
  const body = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: "test-number-id" }, messages: [message] } }] }] });
  const signature = `sha256=${createHmac("sha256", "test-app-secret").update(body).digest("hex")}`;
  await POST(new Request("http://localhost/api/whatsapp", { method: "POST", body, headers: { "X-Hub-Signature-256": signature } }));
  await Promise.all(afterResponse);
  return /\b\d{6}\b/.exec(sent.at(-1)?.text ?? "")?.[0] ?? "";
}

async function seekerWith(data: { email?: null; phone?: string; phoneVerifiedAt?: Date; whatsappPhone?: string; whatsappVerifiedAt?: Date }) {
  const person = await createSeeker();
  await db.user.update({ where: { id: person.id }, data });
  await actAs(person);
  return person;
}
const signUp = (fields: Record<string, string>) => register(undefined, form({ role: "SEEKER", name: SIGNED_UP, password: PASSWORD, acceptTerms: "on", ...fields }));

test("signing up with only a WhatsApp number from abroad: confirm it, log in and reset the password with it", async () => {
  await actAs(null);
  const number = abroad();
  expect(await redirectOf(signUp({ whatsappPhone: number }))).toMatch(/^\/en\/account\/confirm-phone/);
  const person = await db.user.findUniqueOrThrow({ where: { whatsappPhone: number } });
  // Hidden unless its owner decides otherwise
  expect(person).toMatchObject({ phone: null, email: null, whatsapp: null, whatsappVerifiedAt: null });

  await actAs(person);
  const code = await askForCode(number);
  expect(sent[0].to).toBe(number.slice(1));
  await redirectOf(confirmPhone(undefined, form({ code })));
  expect((await user(person.id)).whatsappVerifiedAt).not.toBeNull();

  await actAs(null);
  expect(await redirectOf(login(undefined, form({ identifier: `00${number.slice(1)}`, password: PASSWORD })))).toBe("/en");
  expect(await login(undefined, form({ identifier: number, password: "wrong-1234" }))).toMatchObject({ errors: { form: "invalidCredentials" } });
  expect(await redirectOf(resetWithCode(undefined, form({ phone: number, code: await askForCode(number) })))).toMatch(/^\/en\/reset-password\?token=/);
});

test("with both numbers, only the WhatsApp one is confirmed", async () => {
  await actAs(null);
  const [phone, number] = [local(), abroad()];
  await redirectOf(signUp({ phone, whatsappPhone: number }));
  const person = await db.user.findUniqueOrThrow({ where: { phone } });
  await actAs(person);
  await redirectOf(confirmPhone(undefined, form({ code: await askForCode(number) })));
  const saved = await user(person.id);
  expect(saved.whatsappVerifiedAt).not.toBeNull();
  expect(saved.phoneVerifiedAt).toBeNull();
});

test("the same number typed twice is kept once, and one of another account is refused", async () => {
  await actAs(null);
  const phone = local();
  await redirectOf(signUp({ phone, whatsappPhone: phone }));
  expect(await db.user.findUniqueOrThrow({ where: { phone } })).toMatchObject({ whatsappPhone: null });

  const number = local();
  const other = await seekerWith({ whatsappPhone: number });
  await actAs(null);
  expect(await signUp({ phone: number })).toMatchObject({ errors: { phone: "phoneTaken" } });
  expect(await signUp({ whatsappPhone: number })).toMatchObject({ errors: { whatsappPhone: "phoneTaken" } });
  const person = await seekerWith({});
  expect(await updateWhatsApp(undefined, form({ whatsappNumber: phone, currentPassword: PASSWORD }))).toMatchObject({ errors: { whatsappNumber: "phoneTaken" } });
  expect(await updateAccount(undefined, form({ name: person.name, email: person.email, phone: number, currentPassword: PASSWORD }))).toMatchObject({ errors: { phone: "phoneTaken" } });
  expect((await user(other.id)).whatsappPhone).toBe(number);
});

test("a new number needs the password and starts unconfirmed; showing or hiding it needs none", async () => {
  const person = await seekerWith({ whatsappPhone: abroad(), whatsappVerifiedAt: new Date() });
  const number = abroad();
  expect(await updateWhatsApp(undefined, form({ whatsappNumber: number }))).toMatchObject({ errors: { currentPassword: "currentPasswordRequired" } });
  expect(await updateWhatsApp(undefined, form({ whatsappNumber: "12" }))).toMatchObject({ errors: { whatsappNumber: "whatsappInvalid" } });
  expect(await updateWhatsApp(undefined, form({ whatsappNumber: number, currentPassword: PASSWORD }))).toMatchObject({ saved: true });
  expect(await user(person.id)).toMatchObject({ whatsappPhone: number, whatsappVerifiedAt: null, whatsapp: null });

  await redirectOf(confirmPhone(undefined, form({ code: await askForCode(number) })));
  expect(await updateWhatsApp(undefined, form({ whatsappNumber: number, whatsappShown: "on" }))).toMatchObject({ saved: true });
  expect((await user(person.id)).whatsapp).toBe(number.slice(1));
  expect(await updateWhatsApp(undefined, form({ whatsappNumber: number }))).toMatchObject({ saved: true });
  const saved = await user(person.id);
  expect(saved.whatsapp).toBeNull();
  expect(saved.whatsappVerifiedAt).not.toBeNull();
});

test("a company page has the number only when its owner shows it, and saving the company leaves it alone", async () => {
  const employer = await createEmployer();
  await actAs(employer);
  const number = abroad();
  const kinds = async () => {
    const page = await getCompany(employer.companyId);
    return JSON.stringify(page).includes(number.slice(1));
  };
  await updateWhatsApp(undefined, form({ whatsappNumber: number, currentPassword: PASSWORD }));
  expect(await kinds()).toBe(false);
  await updateWhatsApp(undefined, form({ whatsappNumber: number, whatsappShown: "on" }));
  expect(await kinds()).toBe(true);
  expect(await updateCompany(undefined, form({ companyName: `Co ${randomUUID().slice(0, 8)}`, instagram: "baito" }))).toMatchObject({ saved: true });
  expect(await kinds()).toBe(true);
});

test("the last way to log in cannot be removed", async () => {
  const number = abroad();
  const person = await seekerWith({ email: null, whatsappPhone: number });
  expect(await updateWhatsApp(undefined, form({ whatsappNumber: "", currentPassword: PASSWORD }))).toMatchObject({ errors: { whatsappNumber: "contactRequired" } });
  expect((await user(person.id)).whatsappPhone).toBe(number);

  const mailer = await seekerWith({ whatsappPhone: abroad() });
  expect(await updateAccount(undefined, form({ name: mailer.name, email: "", phone: "", currentPassword: PASSWORD }))).toMatchObject({ saved: true });
  const none = await seekerWith({});
  expect(await updateAccount(undefined, form({ name: none.name, email: "", phone: "" }))).toMatchObject({ errors: { email: "contactRequired" } });
});

test("an unconfirmed WhatsApp number opens no account that has another way in", async () => {
  const [first, second] = [abroad(), abroad()];
  await seekerWith({ whatsappPhone: first });
  expect(await resetWithCode(undefined, form({ phone: first, code: await askForCode(first) }))).toMatchObject({ error: "useEmail" });
  await seekerWith({ email: null, phone: local(), whatsappPhone: second });
  expect(await resetWithCode(undefined, form({ phone: second, code: await askForCode(second) }))).toMatchObject({ error: "notConfirmed" });
});

test("numbers from abroad cannot use up the answers of everyone else", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const month = new Date().toISOString().slice(0, 7);
  await db.rateLimit.create({ data: { key: limitKey("whatsappAbroad", month), count: LIMITS.whatsappAbroad.max, resetAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
  await askForCode(abroad());
  expect(sent).toEqual([]);
  await askForCode(local());
  expect(sent).toHaveLength(1);
  log.mockRestore();
});

test("a deleted account frees its WhatsApp number", async () => {
  const person = await seekerWith({ whatsappPhone: abroad(), whatsappVerifiedAt: new Date() });
  await softDeleteUser(person.id);
  expect(await user(person.id)).toMatchObject({ whatsappPhone: null, whatsappVerifiedAt: null, whatsapp: null });
});
