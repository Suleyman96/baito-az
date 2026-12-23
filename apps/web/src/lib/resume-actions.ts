"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth/session";
import { readFile } from "@/lib/form-files";
import type { ResumeErrorKey } from "@/lib/resumes";
import type { UploadErrorKey } from "@/lib/uploads";
import { deleteQueuedFiles } from "@/server/services/files";
import { setResume } from "@/server/services/own-files";

export type ResumeFormState = { error?: ResumeErrorKey | "noFile" | UploadErrorKey; saved?: boolean } | undefined;

/** The logged-in job seeker; CVs belong to job seekers only. */
async function requireSeeker(formData: FormData) {
  const lang = String(formData.get("lang") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect(`/${hasLocale(lang) ? lang : defaultLocale}/login`);
  if (user.role !== "SEEKER") redirect(`/${hasLocale(lang) ? lang : defaultLocale}/account`);
  return user;
}

/** Uploads or replaces the logged-in seeker's own CV: an `uploadId`, or the file itself as `resume`. */
export async function uploadResume(_prev: ResumeFormState, formData: FormData): Promise<ResumeFormState> {
  const user = await requireSeeker(formData);
  const file = await readFile(user, "RESUME", formData, "resume");
  // A CV is never refused with an image's error
  if ("error" in file) return { error: file.error as ResumeErrorKey | UploadErrorKey };
  if (file.ids.length === 0) return { error: "noFile" };

  const result = await setResume(user, file.ids[0]);
  if (!result.ok) return { error: "uploadInvalid" };
  after(deleteQueuedFiles);
  refresh();
  return { saved: true };
}

/** Removes the seeker's current CV. Copies already sent with applications stay with those applications. */
export async function removeResume(formData: FormData) {
  const user = await requireSeeker(formData);
  await setResume(user, null);
  after(deleteQueuedFiles);
  refresh();
}
