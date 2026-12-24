"use server";

import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { safeNext } from "@/lib/auth/validation";
import { saveJob, unsaveJob } from "@/lib/saved-job-actions";

/**
 * A heart sent as a plain form, before the page's scripts have started: saves or unsaves the job, then opens the page
 * again. Without the redirect the answer to such a form is a blank page, because it leaves out the prerendered part.
 */
export async function submitHeart(jobId: string, save: boolean, formData: FormData) {
  await (save ? saveJob : unsaveJob)(jobId, undefined, formData);
  const field = String(formData.get("lang") ?? "");
  const lang = hasLocale(field) ? field : defaultLocale;
  redirect(safeNext(formData.get("next"), `/${lang}/jobs/${encodeURIComponent(jobId)}`));
}

/** submitHeart with everything in form fields: `jobId`, `save` ("true" or "false"), `lang` and optionally `next`. See HeartButton. */
export async function postHeart(formData: FormData) {
  await submitHeart(String(formData.get("jobId") ?? ""), formData.get("save") === "true", formData);
}
