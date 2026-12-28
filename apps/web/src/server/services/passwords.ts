import "server-only";
import bcrypt from "bcryptjs";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import {
  ADMIN_LINK_HOURS,
  buildPasswordResetEmail,
  hashResetToken,
  isResetTokenShaped,
  MAX_RESET_EMAILS,
  newResetToken,
  RESET_LINK_MINUTES,
  resetLinkUsable,
} from "@/lib/auth/password-reset";
import { db } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { appUrl } from "@/lib/notification-email";
import { describeError } from "@/server/log";
import { checkLimits, clearLimit, limitKey } from "./rate-limit";
import { fail, ok, type Client, type Result, type Viewer } from "./result";

const resetLink = (token: string, lang: Locale) => `${appUrl()}/${lang}/reset-password?token=${token}`;

/**
 * "Forgot password", before the answer: only checks the limits. The caller answers and then runs
 * sendPasswordResetLink, so neither the answer nor its timing tells which emails are registered.
 */
export async function requestPasswordReset(email: string, client: Client): Promise<Result<null, "tooManyRequests">> {
  return (await checkLimits([["resetIp", client.ip], ["resetAccount", email]], "tooManyRequests")) ?? ok(null);
}

/** Emails a one-time link to the account with this email, if there is one. Runs after the answer and never throws. */
export async function sendPasswordResetLink(email: string, lang: Locale): Promise<void> {
  try {
    const user = await db.user.findUnique({ where: { email }, select: { id: true, name: true, blockedAt: true, deletedAt: true } });
    // A blocked account could not log in with a new password either
    if (!user || user.blockedAt || user.deletedAt) return;

    const since = new Date(Date.now() - RESET_LINK_MINUTES * 60 * 1000);
    const recent = await db.passwordResetToken.count({ where: { userId: user.id, email: { not: null }, createdAt: { gte: since } } });
    if (recent >= MAX_RESET_EMAILS) return;

    const { token, hash } = newResetToken();
    await db.$transaction([
      // Expired links are of no use; removing them keeps the table small
      db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
      db.passwordResetToken.create({
        data: { id: hash, userId: user.id, email, expiresAt: new Date(Date.now() + RESET_LINK_MINUTES * 60 * 1000) },
      }),
    ]);

    if (!mailer.configured) {
      console.warn("Password reset asked for, but email sending is not configured (RESEND_API_KEY)");
      return;
    }
    await mailer.send(buildPasswordResetEmail({ to: email, name: user.name, link: resetLink(token, lang), t: getDictionary(lang).passwordReset.email }));
  } catch (e) {
    console.error("Could not send a password reset email:", describeError(e));
  }
}

/** Sets a new password through a reset link, then logs the account out everywhere. NOT_FOUND: the link is not valid. */
export async function resetPassword(token: unknown, password: string): Promise<Result<null>> {
  if (!isResetTokenShaped(token)) return fail("NOT_FOUND");
  const id = hashResetToken(token);
  const link = await db.passwordResetToken.findUnique({
    where: { id },
    select: { email: true, expiresAt: true, user: { select: { id: true, email: true, phone: true, whatsappPhone: true, blockedAt: true, deletedAt: true } } },
  });
  if (!link || !resetLinkUsable(link, link.user, new Date())) return fail("NOT_FOUND");

  const passwordHash = await bcrypt.hash(password, 10);
  const used = await db.$transaction(async (tx) => {
    // Taking the link first makes it single-use even if the form is sent twice at once
    const { count } = await tx.passwordResetToken.deleteMany({ where: { id } });
    if (count === 0) return false;
    const userId = link.user.id;
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    // Other links of this account, every session (whoever knew the old password is logged out) and
    // the failed logins that may have locked the account
    await tx.passwordResetToken.deleteMany({ where: { userId } });
    await tx.session.deleteMany({ where: { userId } });
    const accounts = [link.user.email, link.user.phone, link.user.whatsappPhone].filter((k): k is string => !!k);
    const limits = [...accounts.map((account) => limitKey("loginAccount", account)), limitKey("currentPassword", userId)];
    await tx.rateLimit.deleteMany({ where: { key: { in: limits } } });
    return true;
  });
  return used ? ok(null) : fail("NOT_FOUND");
}

/**
 * Asks a logged-in user for their password again. Limited, so someone who got hold of an open session cannot
 * guess it. `field`: where the form or request has the password.
 */
export async function checkCurrentPassword(viewer: Pick<Viewer, "id">, password: string, field: string): Promise<Result<null, "currentPasswordWrong" | "tooManyAttempts">> {
  const limited = await checkLimits([["currentPassword", viewer.id]], "tooManyAttempts");
  if (limited) return limited;
  const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(password, passwordHash))) return fail("VALIDATION", { [field]: "currentPasswordWrong" });
  await clearLimit("currentPassword", viewer.id);
  return ok(null);
}

/** Changes the viewer's own password. Every other device is logged out, and reset links sent before stop working. */
export async function changePassword(viewer: Viewer, input: { currentPassword: string; newPassword: string }): Promise<Result<null, "currentPasswordWrong" | "tooManyAttempts">> {
  const checked = await checkCurrentPassword(viewer, input.currentPassword, "currentPassword");
  if (!checked.ok) return checked;

  const newHash = await bcrypt.hash(input.newPassword, 10);
  await db.$transaction([
    db.user.update({ where: { id: viewer.id }, data: { passwordHash: newHash } }),
    db.session.deleteMany({ where: { userId: viewer.id, id: { not: viewer.sessionId } } }),
    db.passwordResetToken.deleteMany({ where: { userId: viewer.id } }),
  ]);
  return ok(null);
}

/**
 * An admin makes a reset link for an account, for someone who cannot use the email reset (e.g. signed up
 * with a phone only). The admin hands it over after checking who asks. Shown once and never stored, only
 * its hash; a new one replaces the previous admin link of that account. Not for admin accounts, so one
 * admin cannot take over another.
 */
export async function createAdminResetLink(viewer: Viewer, userId: string, lang: Locale): Promise<Result<{ link: string }>> {
  if (viewer.role !== "ADMIN") return fail("FORBIDDEN");
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true, blockedAt: true, deletedAt: true } });
  if (!user || user.role === "ADMIN" || user.blockedAt || user.deletedAt) return fail("FORBIDDEN");

  const { token, hash } = newResetToken();
  await db.$transaction([
    db.passwordResetToken.deleteMany({ where: { OR: [{ userId: user.id, createdById: { not: null } }, { expiresAt: { lt: new Date() } }] } }),
    db.passwordResetToken.create({
      data: { id: hash, userId: user.id, createdById: viewer.id, expiresAt: new Date(Date.now() + ADMIN_LINK_HOURS * 60 * 60 * 1000) },
    }),
  ]);
  return ok({ link: resetLink(token, lang) });
}
