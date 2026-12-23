"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { clientIp } from "@/server/client-ip";
import * as auth from "@/server/services/auth";
import { deleteSession, setSessionCookie } from "./session";
import { fieldErrors, loginSchema, registerSchema, safeNext, type AuthErrorKey } from "./validation";

export type AuthFormState = {
  errors: Partial<Record<string, AuthErrorKey>>;
  // Echoed back so the form keeps what the user typed (never the password)
  values: Record<string, string>;
} | undefined;

function homeFor(formData: FormData) {
  const lang = String(formData.get("lang") ?? "");
  return `/${hasLocale(lang) ? lang : defaultLocale}`;
}

function textValues(formData: FormData, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));
}

export async function register(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = textValues(formData, ["role", "name", "email", "phone", "companyName", "acceptTerms"]);
  const parsed = registerSchema.safeParse({ ...values, password: String(formData.get("password") ?? "") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const result = await auth.register(parsed.data, { kind: "WEB" }, { ip: clientIp(await headers()) });
  if (!result.ok) {
    const { form, ...errors } = result.fields ?? {};
    // The sign-up form has no place for a general error, so it is shown at the email field, like contactRequired
    return { errors: form ? { email: form } : errors, values };
  }
  await setSessionCookie(result.data.session);
  redirect(safeNext(formData.get("next"), homeFor(formData)));
}

export async function login(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = textValues(formData, ["identifier"]);
  const failed: AuthFormState = { errors: { form: "invalidCredentials" }, values };

  const parsed = loginSchema.safeParse({ ...values, password: String(formData.get("password") ?? "") });
  if (!parsed.success) return failed;

  const result = await auth.logIn(parsed.data, { kind: "WEB" }, { ip: clientIp(await headers()) });
  if (!result.ok) return { errors: result.fields ?? {}, values };
  await setSessionCookie(result.data.session);
  redirect(safeNext(formData.get("next"), homeFor(formData)));
}

export async function logout(formData: FormData) {
  await deleteSession();
  redirect(homeFor(formData));
}
