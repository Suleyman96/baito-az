"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { defaultLocale, hasLocale, type Locale } from "@/i18n/config";
import type { PasswordProblem } from "@/lib/validation-rules";
import { clientIp } from "@/server/client-ip";
import * as passwords from "@/server/services/passwords";
import { isResetTokenShaped } from "./password-reset";
import { getViewer } from "./session";
import { resetPasswordSchema, resetRequestSchema } from "./validation";

export type ResetRequestState = { error?: "emailInvalid" | "tooManyRequests"; email: string; sent?: boolean } | undefined;
export type ResetPasswordState = { error?: PasswordProblem | "linkInvalid" } | undefined;
export type AdminResetLinkState = { link?: string; error?: "notAllowed" } | undefined;

const langOf = (formData: FormData): Locale => {
  const lang = String(formData.get("lang") ?? "");
  return hasLocale(lang) ? lang : defaultLocale;
};

/**
 * "Forgot password": emails a one-time link to the account with this email. The answer is the same
 * whether or not such an account exists, and all the work happens after the response, so neither the
 * text nor the response time tells which emails are registered.
 */
export async function requestPasswordReset(_prev: ResetRequestState, formData: FormData): Promise<ResetRequestState> {
  const lang = langOf(formData);
  const email = String(formData.get("email") ?? "");
  const parsed = resetRequestSchema.safeParse({ email });
  if (!parsed.success) return { error: "emailInvalid", email };

  const result = await passwords.requestPasswordReset(parsed.data.email, { ip: clientIp(await headers()) });
  if (!result.ok) return { error: "tooManyRequests", email };
  after(() => passwords.sendPasswordResetLink(parsed.data.email, lang));
  return { sent: true, email: parsed.data.email };
}

/** Sets a new password through a reset link, then logs the account out everywhere. */
export async function resetPassword(_prev: ResetPasswordState, formData: FormData): Promise<ResetPasswordState> {
  const token = formData.get("token");
  if (!isResetTokenShaped(token)) return { error: "linkInvalid" };
  const parsed = resetPasswordSchema.safeParse({ password: String(formData.get("password") ?? "") });
  // The rule it broke: too short, no letter or digit, or too long
  if (!parsed.success) return { error: parsed.error.issues[0].message as PasswordProblem };

  const result = await passwords.resetPassword(token, parsed.data.password);
  if (!result.ok) return { error: "linkInvalid" };
  redirect(`/${langOf(formData)}/login?reset=1`);
}

/** An admin makes a reset link to hand over to an account's owner (see the service for who can get one). */
export async function createAdminResetLink(_prev: AdminResetLinkState, formData: FormData): Promise<AdminResetLinkState> {
  const viewer = await getViewer();
  const result = viewer && (await passwords.createAdminResetLink(viewer, String(formData.get("id") ?? ""), langOf(formData)));
  return result?.ok ? { link: result.data.link } : { error: "notAllowed" };
}
