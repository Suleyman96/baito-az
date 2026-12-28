import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { buildEmailChangedNotice } from "@/lib/auth/email-changed";
import { db } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { appUrl } from "@/lib/notification-email";
import { describeError } from "@/server/log";
import { checkCurrentPassword } from "./passwords";
import { checkLimits } from "./rate-limit";
import { fail, ok, type Result, type Viewer } from "./result";

/** undefined: not mentioned, or as it is already; null: removed */
export type Contacts = { email?: string | null; phone?: string | null; whatsappPhone?: string | null };
/** Whom to tell that the email is no longer the account's */
export type EmailNotice = { to: string; name: string };
export type ContactChangeKey = "currentPasswordRequired" | "currentPasswordWrong" | "tooManyAttempts" | "tooManyRequests";

/**
 * To be asked before an email, phone or WhatsApp number of an account is saved. They can be used to log in or to reset the
 * password, so changing one needs the current password: a stolen login alone must not be enough to keep the owner out.
 * Save only the `contacts` it gives back. They are the ones that differ from the account's; when there are none,
 * nothing is asked.
 *
 * The answer "already taken" tells which contacts are registered, so trying many is limited, as at sign-up. Removing
 * one is not counted.
 */
export async function approveContactChange(
  { id }: Pick<Viewer, "id">,
  next: Contacts,
  currentPassword: string | undefined,
): Promise<Result<{ contacts: Contacts; notice: EmailNotice | null }, ContactChangeKey>> {
  const now = await db.user.findUniqueOrThrow({ where: { id }, select: { name: true, email: true, phone: true, whatsappPhone: true } });
  const changed = (["email", "phone", "whatsappPhone"] as const).filter((contact) => next[contact] !== undefined && next[contact] !== now[contact]);
  if (changed.length === 0) return ok({ contacts: {}, notice: null });

  if (!currentPassword) return fail("VALIDATION", { currentPassword: "currentPasswordRequired" });
  const checked = await checkCurrentPassword({ id }, currentPassword, "currentPassword");
  if (!checked.ok) return checked;
  const limited = await checkLimits(changed.filter((contact) => next[contact]).map(() => ["contactChange", id]), "tooManyRequests");
  if (limited) return limited;

  return ok({
    contacts: Object.fromEntries(changed.map((contact) => [contact, next[contact]])),
    notice: now.email && changed.includes("email") ? { to: now.email, name: now.name } : null,
  });
}

/**
 * Unused password reset links and codes end with the contacts they were made for: the old inbox or phone may be someone
 * else's now. Part of the transaction that saves the contacts.
 */
export async function dropResetLinks(tx: Prisma.TransactionClient, { id }: Pick<Viewer, "id">, contacts: Contacts) {
  if (Object.keys(contacts).length === 0) return;
  await tx.passwordResetToken.deleteMany({ where: { userId: id } });
  await tx.phoneCode.deleteMany({ where: { userId: id } });
}

/** Tells the old email that it was changed or removed, without the new one. Runs after the answer and never throws. */
export async function sendEmailChangedNotice({ to, name }: EmailNotice, lang: Locale): Promise<void> {
  try {
    if (!mailer.configured) {
      console.warn("An account's email changed, but email sending is not configured (RESEND_API_KEY)");
      return;
    }
    await mailer.send(buildEmailChangedNotice({ to, name, link: `${appUrl()}/${lang}/about`, t: getDictionary(lang).account.emailChangedNotice }));
  } catch (e) {
    console.error("Could not tell the old email about its change:", describeError(e));
  }
}
