"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { companyNameKey } from "@/lib/company-name";
import { db } from "@/lib/db";
import { readFile } from "@/lib/form-files";
import { approximatePoint, storedPoint } from "@/lib/geo";
import type { ImageErrorKey } from "@/lib/images";
import { parseSocialLinks, SOCIAL_KINDS } from "@/lib/social-links";
import type { UploadErrorKey } from "@/lib/uploads";
import { deleteQueuedFiles } from "@/server/services/files";
import * as me from "@/server/services/me";
import { setAvatar } from "@/server/services/own-files";
import * as passwords from "@/server/services/passwords";
import { softDeleteUser } from "./delete-account";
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
  const result = await me.updateAccount(user, { name, email, phone });
  if (!result.ok) return { errors: result.fields ?? {}, values };
  refresh();
  return { errors: {}, values, saved: true };
}

/** Rounds the exact points of a private person's jobs, left from when they posted as a company. */
async function roundJobPoints(tx: Prisma.TransactionClient, ownerId: string) {
  const jobs = await tx.job.findMany({ where: { company: { ownerId }, geoExact: true }, select: { id: true, latitude: true, longitude: true } });
  for (const { id, latitude, longitude } of jobs) {
    if (latitude === null || longitude === null) continue;
    await tx.job.update({ where: { id }, data: { ...approximatePoint({ latitude, longitude }), geoExact: false } });
  }
}

export async function updateCompany(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const user = await requireUser(formData);
  const values = text(formData, ["companyName", "description", "phone", "address", "latitude", "longitude", ...SOCIAL_KINDS]);
  const parsed = companySchema.safeParse(values);
  const social = parseSocialLinks(values);
  if (!parsed.success || !social.success) {
    return { errors: { ...(parsed.success ? {} : fieldErrors(parsed.error)), ...(social.success ? {} : social.errors) }, values };
  }

  // Another company already registered under this name (case and spaces ignored)
  const nameKey = parsed.data.companyName ? companyNameKey(parsed.data.companyName) : null;
  if (nameKey && (await db.company.findFirst({ where: { nameKey, ownerId: { not: user.id } }, select: { id: true } }))) {
    return { errors: { companyName: "companyNameTaken" }, values };
  }

  const { latitude, longitude } = parsed.data;
  const privatePerson = nameKey === null;
  const point = latitude !== undefined && longitude !== undefined ? storedPoint({ latitude, longitude }, privatePerson) : { latitude: null, longitude: null };

  try {
    await db.$transaction(async (tx) => {
      await tx.company.updateMany({
        where: { ownerId: user.id },
        data: {
          // Private persons post under their own name
          name: parsed.data.companyName ?? user.name,
          nameKey,
          description: parsed.data.description ?? null,
          phone: parsed.data.phone ?? null,
          address: parsed.data.address ?? null,
          ...point,
        },
      });
      if (privatePerson) await roundJobPoints(tx, user.id);
    });
  } catch (e) {
    // Unique constraint: another company took this name between the check above and this save
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { errors: { companyName: "companyNameTaken" }, values };
    throw e;
  }
  // Social links belong to the account, so the company page shows its owner's links
  await db.user.update({ where: { id: user.id }, data: social.data });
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
 * Deletes the logged-in user's own profile after they confirm and give their current password,
 * checked here against the stored hash. Then logs them out (see softDeleteUser for what is kept).
 */
export async function deleteAccount(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const lang = String(formData.get("lang") ?? "");
  const user = await requireUser(formData);
  // Admin accounts run the site; they are not removed from a profile page
  if (user.role === "ADMIN") return { errors: { form: "deleteNotAllowed" }, values: {} };
  if (formData.get("confirm") !== "on") return { errors: { confirm: "confirmRequired" }, values: {} };

  const password = String(formData.get("password") ?? "");
  if (!password) return { errors: { password: "currentPasswordWrong" }, values: {} };
  const checked = await passwords.checkCurrentPassword(user, password, "password");
  if (!checked.ok) return { errors: checked.fields ?? {}, values: {} };

  await softDeleteUser(user.id);
  after(deleteQueuedFiles);
  await deleteSession();
  redirect(`/${hasLocale(lang) ? lang : defaultLocale}/goodbye`);
}
