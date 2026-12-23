"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { APPLICATION_STATUSES, applySchema, type ApplicationStatusValue, type ApplyErrorKey } from "@/lib/applications";
import { getCurrentUser } from "@/lib/auth/session";
import { notifyNewApplication } from "@/lib/notify";
import * as applications from "@/server/services/applications";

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

/** The employer of the job sets an application's status. */
export async function updateApplicationStatus(formData: FormData) {
  const user = await getCurrentUser();
  if (user?.role !== "EMPLOYER") redirect(`/${langOf(formData)}`);
  const status = String(formData.get("status") ?? "");
  if (!(APPLICATION_STATUSES as readonly string[]).includes(status)) return;

  await applications.setApplicationStatus(user, String(formData.get("id") ?? ""), status as ApplicationStatusValue);
  refresh();
}
