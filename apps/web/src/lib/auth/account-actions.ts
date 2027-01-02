"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { readFile } from "@/lib/form-files";
import type { ImageErrorKey } from "@/lib/images";
import { LINK_KINDS, parseSocialLinks } from "@/lib/social-links";
import type { UploadErrorKey } from "@/lib/uploads";
import { normalizeWhatsApp } from "@/lib/validation-rules";
import { deleteOwnAccount } from "@/server/services/account-deletion";
import { sendEmailChangedNotice } from "@/server/services/contact-change";
import { deleteQueuedFiles } from "@/server/services/files";
import * as me from "@/server/services/me";
import { saveCompany } from "@/server/services/own-company";
import { setAvatar } from "@/server/services/own-files";
import * as passwords from "@/server/services/passwords";
import { saveWhatsAppNumber } from "@/server/services/whatsapp-number";
import { deleteSession, getViewer } from "./session";
import { accountSchema, companySchema, fieldErrors, passwordChangeSchema, type AuthErrorKey } from "./validation";

export type AccountFormState = {
  errors: Partial<Record<string, AuthErrorKey>>;
  values: Record<string, string>;
  saved?: boolean;
} | undefined;

async function requireUser(formData: FormData) {
  const lang = String(formData.get("lang") ?? "");
  const user = await getViewer();
  if (!user) redirect(`/${hasLocale(lang) ? lang : defaultLocale}/login`);
  return user;
}

const text = (formData: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));

export async function updateAccount(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const user = await requireUser(formData);
  const values = text(formData, ["name", "email", "phone"]);
  const parsed = accountSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  // null clears a contact the user removed
  const { name, email = null, phone = null } = parsed.data;
  // The password is never echoed back into the form
  const result = await me.updateAccount(user, { name, email, phone, currentPassword: String(formData.get("currentPassword") ?? "") });
  if (!result.ok) {
    const { form, ...errors } = result.fields ?? {};
    // This form has no place for a general error, so it is shown at the field it is about
    if (form) return { errors: { [form === "tooManyAttempts" ? "currentPassword" : phone ? "phone" : "email"]: form }, values };
    return { errors, values };
  }
  const { notice } = result.data;
  const lang = String(formData.get("lang") ?? "");
  if (notice) after(() => sendEmailChangedNotice(notice, hasLocale(lang) ? lang : defaultLocale));
  refresh();
  return { errors: {}, values, saved: true };
}

/** The account's WhatsApp number, and whether everyone sees it on the profile */
export async function updateWhatsApp(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const user = await requireUser(formData);
  const values = text(formData, ["whatsappNumber", "whatsappShown"]);
  const number = normalizeWhatsApp(values.whatsappNumber);
  if (values.whatsappNumber.trim() && !number) return { errors: { whatsappNumber: "whatsappInvalid" }, values };

  const result = await saveWhatsAppNumber(user, { number, shown: values.whatsappShown === "on", currentPassword: String(formData.get("currentPassword") ?? "") });
  if (!result.ok) {
    const { form, ...errors } = result.fields ?? {};
    // This form has no place for a general error, so it is shown at the field it is about
    return { errors: form ? { [form === "tooManyAttempts" ? "currentPassword" : "whatsappNumber"]: form } : errors, values };
  }
  refresh();
  return { errors: {}, values, saved: true };
}

export async function updateCompany(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const user = await requireUser(formData);
  const values = text(formData, ["companyName", "description", "phone", "address", "latitude", "longitude", ...LINK_KINDS]);
  const parsed = companySchema.safeParse(values);
  const social = parseSocialLinks(values, LINK_KINDS);
  if (!parsed.success || !social.success) {
    return { errors: { ...(parsed.success ? {} : fieldErrors(parsed.error)), ...(social.success ? {} : social.errors) }, values };
  }

  const { companyName = null, description = null, phone = null, address = null, latitude, longitude } = parsed.data;
  const point = latitude !== undefined && longitude !== undefined ? { latitude, longitude } : null;
  const result = await saveCompany(user, { companyName, description, phone, address, point, links: social.data });
  if (!result.ok) return { errors: result.fields ?? {}, values };
  refresh();
  return { errors: {}, values, saved: true };
}

export async function changePassword(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const viewer = await requireUser(formData);
  const parsed = passwordChangeSchema.safeParse(text(formData, ["currentPassword", "newPassword"]));
  // Passwords are never echoed back into the form
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: {} };

  const result = await passwords.changePassword(viewer, parsed.data);
  if (!result.ok) {
    const { form, ...errors } = result.fields ?? {};
    // This form has no place for a general error, so "too many attempts" is shown at the current password
    return { errors: form ? { currentPassword: form } : errors, values: {} };
  }
  return { errors: {}, values: {}, saved: true };
}

export type AvatarFormState = { error?: ImageErrorKey | "imageRequired" | UploadErrorKey; saved?: boolean } | undefined;

/** Sets or replaces the logged-in user's own profile photo: an `uploadId`, or the file itself as `avatar`. */
export async function updateAvatar(_prev: AvatarFormState, formData: FormData): Promise<AvatarFormState> {
  const user = await requireUser(formData);
  const file = await readFile(user, "AVATAR", formData, "avatar");
  // A photo is never refused with a CV's error
  if ("error" in file) return { error: file.error as ImageErrorKey | UploadErrorKey };
  if (file.ids.length === 0) return { error: "imageRequired" };

  const result = await setAvatar(user, file.ids[0]);
  if (!result.ok) return { error: "uploadInvalid" };
  after(deleteQueuedFiles);
  refresh();
  return { saved: true };
}

export async function removeAvatar(formData: FormData) {
  const user = await requireUser(formData);
  await setAvatar(user, null);
  after(deleteQueuedFiles);
  refresh();
}

/**
 * Deletes the logged-in user's own profile after they confirm and give their current password, and logs them out
 * (see softDeleteUser for what is kept).
 */
export async function deleteAccount(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const lang = String(formData.get("lang") ?? "");
  const user = await requireUser(formData);
  const result = await deleteOwnAccount(user, { confirm: formData.get("confirm") === "on", password: String(formData.get("password") ?? "") });
  if (!result.ok) return { errors: result.fields ?? {}, values: {} };
  after(deleteQueuedFiles);
  await deleteSession();
  redirect(`/${hasLocale(lang) ? lang : defaultLocale}/goodbye`);
}
