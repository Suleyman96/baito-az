"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/validation";
import * as savedJobs from "@/server/services/saved-jobs";

/** error: the job is no longer listed, so it cannot be saved (text: apply.errors.jobUnavailable) */
export type SavedJobState = { saved: boolean; error?: "jobUnavailable" } | undefined;

/** The logged-in user, or the login page and then back to where they pressed the button. */
async function requireUser(jobId: string, formData: FormData) {
  const user = await getCurrentUser();
  if (user) return user;
  const field = String(formData.get("lang") ?? "");
  const lang = hasLocale(field) ? field : defaultLocale;
  redirect(`/${lang}/login?next=${encodeURIComponent(safeNext(formData.get("next"), `/${lang}/jobs/${jobId}`))}`);
}

// For useActionState, with the job bound: saveJob.bind(null, job.id). Form fields: `lang`, and optionally `next`,
// the page to come back to after logging in (the job's page if left out). Any role can save jobs.

export async function saveJob(jobId: string, _prev: SavedJobState, formData: FormData): Promise<SavedJobState> {
  const result = await savedJobs.saveJob(await requireUser(jobId, formData), jobId);
  refresh();
  return result.ok ? { saved: true } : { saved: false, error: "jobUnavailable" };
}

export async function unsaveJob(jobId: string, _prev: SavedJobState, formData: FormData): Promise<SavedJobState> {
  await savedJobs.unsaveJob(await requireUser(jobId, formData), jobId);
  refresh();
  return { saved: false };
}
