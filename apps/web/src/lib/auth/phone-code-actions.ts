"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { readCode } from "@/lib/code-input";
import { normalizeWhatsApp } from "@/lib/validation-rules";
import { clientIp } from "@/server/client-ip";
import * as phoneCodes from "@/server/services/phone-codes";
import { getViewer } from "./session";
import { safeNext } from "./validation";

export type PhoneCodeState = { error: phoneCodes.CodeError | "phoneInvalid" | "codeInvalid"; phone: string } | undefined;

const homeFor = (formData: FormData) => {
  const lang = String(formData.get("lang") ?? "");
  return `/${hasLocale(lang) ? lang : defaultLocale}`;
};

/** "Forgot password" with a code from WhatsApp: a right one opens the page for the new password. */
export async function resetWithCode(_prev: PhoneCodeState, formData: FormData): Promise<PhoneCodeState> {
  const typed = String(formData.get("phone") ?? "");
  const phone = normalizeWhatsApp(typed);
  if (!phone) return { error: "phoneInvalid", phone: typed };
  const code = readCode(formData.get("code"));
  if (!code) return { error: "codeInvalid", phone: typed };

  const result = await phoneCodes.resetWithCode(phone, code, { ip: clientIp(await headers()) });
  if ("error" in result) return { error: result.error, phone: typed };
  redirect(`${homeFor(formData)}/reset-password?token=${result.token}`);
}

/** Confirms the logged-in user's own number with a code from WhatsApp. */
export async function confirmPhone(_prev: PhoneCodeState, formData: FormData): Promise<PhoneCodeState> {
  const home = homeFor(formData);
  const viewer = await getViewer();
  if (!viewer) redirect(`${home}/login`);
  const code = readCode(formData.get("code"));
  if (!code) return { error: "codeInvalid", phone: "" };

  const { error } = await phoneCodes.confirmPhone(viewer, code, { ip: clientIp(await headers()) });
  if (error) return { error, phone: "" };
  // The reminder is in the layout, which stays as it is when only the page changes
  refresh();
  redirect(safeNext(formData.get("next"), `${home}/account`));
}
