"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { clientIp } from "@/server/client-ip";
import * as auth from "@/server/services/auth";
import { whatsApp } from "@/server/whatsapp";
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
  const values = textValues(formData, ["role", "name", "email", "phone", "whatsappPhone", "companyName", "acceptTerms"]);
  const parsed = registerSchema.safeParse({ ...values, password: String(formData.get("password") ?? "") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const result = await auth.register(parsed.data, { kind: "WEB" }, { ip: clientIp(await headers()) });
  if (!result.ok) {
    // `form`: an error about no single field, such as too many attempts
    return { errors: result.fields ?? {}, values };
  }
  await setSessionCookie(result.data.session);
  const next = safeNext(formData.get("next"), homeFor(formData));
  redirect(whatsApp && (parsed.data.phone || parsed.data.whatsappPhone) ? `${homeFor(formData)}/account/confirm-phone?next=${encodeURIComponent(next)}` : next);
}

export async function login(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = textValues(formData, ["identifier"]);
  const failed: AuthFormState = { errors: { form: "invalidCredentials" }, values };

  const parsed = loginSchema.safeParse({ ...values, password: String(formData.get("password") ?? "") });
  if (!parsed.success) return failed;

  const result = await auth.logIn(parsed.data, { kind: "WEB" }, { ip: clientIp(await headers()) });
  if (!result.ok) {
    const error = result.fields?.form;
    // Admins are refused in the app only
    return error && error !== "adminsUseWebsite" ? { errors: { form: error }, values } : failed;
  }
  await setSessionCookie(result.data.session);
  redirect(safeNext(formData.get("next"), homeFor(formData)));
}

export async function logout(formData: FormData) {
  await deleteSession();
  redirect(homeFor(formData));
}
