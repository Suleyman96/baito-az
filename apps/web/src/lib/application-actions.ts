"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { applySchema, EMPLOYER_STATUSES, type ApplyErrorKey, type EmployerStatus } from "@/lib/applications";
import { getCurrentUser } from "@/lib/auth/session";
import { notifyAnswer, notifyNewApplication, notifyWithdrawal } from "@/lib/notify";
import * as applications from "@/server/services/applications";
import { deleteQueuedFiles } from "@/server/services/files";

export type ApplyState = { error?: ApplyErrorKey; applied?: boolean; message?: string } | undefined;

const langOf = (formData: FormData) => {
  const lang = String(formData.get("lang") ?? "");
  return hasLocale(lang) ? lang : defaultLocale;
};

/** A logged-in job seeker applies to a listed job with their current CV and an optional message. */
export async function applyToJob(jobId: string, _prev: ApplyState, formData: FormData): Promise<ApplyState> {
  const lang = langOf(formData);
  const user = await getCurrentUser();
  // Not logged in: log in, then come back to this job
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/jobs/${jobId}`)}`);
  if (user.role !== "SEEKER") return { error: "seekersOnly" };

  const parsed = applySchema.safeParse({ message: String(formData.get("message") ?? "") });
  const message = String(formData.get("message") ?? "");
  if (!parsed.success) return { error: "messageLong", message };

  const result = await applications.applyToJob(user, jobId, parsed.data.message ?? null);
  if (!result.ok) {
    const error = result.fields?.form ?? "jobUnavailable";
    // A job that is gone has no form left to keep the message in
    return error === "jobUnavailable" ? { error } : { error, message };
  }

  // Only after the application is saved, and after the response: the job seeker never waits for the
  // email, and it never fails the application (errors are recorded and logged)
  const { id, created } = result.data;
  if (created) after(() => notifyNewApplication(id));
  refresh();
  return { applied: true };
}

/**
 * A job seeker takes back their own application. When that is no longer possible, the refreshed page shows why:
 * the employer's answer or the completed job.
 */
export async function withdrawApplication(formData: FormData) {
  const user = await getCurrentUser();
  if (user?.role !== "SEEKER") redirect(`/${langOf(formData)}`);

  const id = String(formData.get("id") ?? "");
  const result = await applications.withdrawApplication(user, id);
  if (result.ok && result.data.changed) {
    after(() => notifyWithdrawal(id));
    after(deleteQueuedFiles);
  }
  refresh();
}

export type AnswerState = { error: "failed" } | undefined;

/** The employer of the job sets an application's status, and the job seeker is told. The refreshed page shows the new one. */
export async function updateApplicationStatus(formData: FormData): Promise<AnswerState> {
  const user = await getCurrentUser();
  if (user?.role !== "EMPLOYER") redirect(`/${langOf(formData)}`);
  const status = String(formData.get("status") ?? "");
  if (!(EMPLOYER_STATUSES as readonly string[]).includes(status)) return { error: "failed" };

  const id = String(formData.get("id") ?? "");
  const result = await applications.setApplicationStatus(user, id, status as EmployerStatus);
  if (result.ok) after(() => notifyAnswer(id, status as EmployerStatus));
  // Also when it failed: the job seeker may have withdrawn it meanwhile
  refresh();
  return result.ok ? undefined : { error: "failed" };
}
