"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth/session";
import { readImages } from "@/lib/form-files";
import { MAX_JOB_IMAGES, type ImageErrorKey } from "@/lib/images";
import { LINK_KINDS, parseSocialLinks } from "@/lib/social-links";
import type { UploadErrorKey } from "@/lib/uploads";
import { availableDays, parseWorkerProfile, type WorkerProfileErrorKey } from "@/lib/worker-profile";
import { getOwnWorkerProfile } from "@/lib/worker-directory";
import type { ContactChangeKey } from "@/server/services/contact-change";
import { deleteQueuedFiles } from "@/server/services/files";
import * as profiles from "@/server/services/worker-profile";

export type WorkerProfileState = {
  errors: Partial<Record<string, WorkerProfileErrorKey | ImageErrorKey | UploadErrorKey | "phoneTaken" | "locationInvalid" | "socialInvalid" | ContactChangeKey>>;
  values: Record<string, string | string[]>;
  saved?: boolean;
} | undefined;

const MULTI = ["additionalProfessions", "skills", "preferredDistricts", "workTypes"];

/** Saves the logged-in job seeker's own work profile (and the name and phone it shows/keeps on the account). */
export async function saveWorkerProfile(_prev: WorkerProfileState, formData: FormData): Promise<WorkerProfileState> {
  const lang = String(formData.get("lang") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect(`/${hasLocale(lang) ? lang : defaultLocale}/login`);
  if (user.role !== "SEEKER") redirect(`/${hasLocale(lang) ? lang : defaultLocale}/account`);

  // Echoed back so the form keeps what was typed (files cannot be echoed; the picker keeps them), except the password
  const values: Record<string, string | string[]> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string" || key.startsWith("$") || key === "lang" || key === "removeImage" || key === "imageUpload" || key === "currentPassword") continue;
    if (MULTI.includes(key)) values[key] = [...((values[key] as string[]) ?? []), value];
    else values[key] = value;
  }

  const parsed = parseWorkerProfile(values);
  const social = parseSocialLinks(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])), LINK_KINDS);
  if (!parsed.success || !social.success) {
    return { errors: { ...(parsed.success ? {} : parsed.errors), ...(social.success ? {} : social.errors) }, values };
  }
  const { availableWeekdays, availableWeekends, ...profile } = parsed.data;
  const wrongPlace = await profiles.checkPlace(profile);
  if (wrongPlace) return { errors: { locationId: "locationInvalid" }, values };

  // Only this profile's own images can be removed
  const requested = new Set(formData.getAll("removeImage").map(String));
  const portfolio = (await getOwnWorkerProfile(user.id))?.portfolio ?? [];
  const kept = portfolio.filter(({ id }) => !requested.has(id)).length;
  const images = await readImages(user, "PORTFOLIO", formData, MAX_JOB_IMAGES - kept);
  // Work samples are never refused with a CV's error
  if ("error" in images) return { errors: { images: images.error as ImageErrorKey | UploadErrorKey }, values };

  const result = await profiles.saveWorkerProfile(user, {
    ...profile,
    socialLinks: social.data,
    days: (saved) => availableDays(availableWeekdays, availableWeekends, saved),
    keepImage: (id) => !requested.has(id),
    uploadIds: images.ids,
    currentPassword: String(formData.get("currentPassword") ?? ""),
  });
  if (!result.ok) {
    const { form, phone, locationId, portfolioUploadIds, currentPassword } = result.fields ?? {};
    // Only a new number is counted, so it is shown there
    if (form === "tooManyRequests") return { errors: { phone: form }, values };
    if (form === "tooManyAttempts") return { errors: { currentPassword: form }, values };
    if (currentPassword) return { errors: { currentPassword: currentPassword === "currentPasswordRequired" ? currentPassword : "currentPasswordWrong" }, values };
    if (phone || locationId) return { errors: phone ? { phone: "phoneTaken" } : { locationId: "locationInvalid" }, values };
    return { errors: { images: portfolioUploadIds ? "imagesTooMany" : "uploadInvalid" }, values };
  }
  after(deleteQueuedFiles);
  refresh();
  return { errors: {}, values, saved: true };
}
