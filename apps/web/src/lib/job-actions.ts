"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { readImages } from "@/lib/form-files";
import type { ImageErrorKey } from "@/lib/images";
import { monthlyExpiry } from "@/lib/job-expiry";
import type { JobFormErrorKey, WorkplaceErrorKey } from "@/lib/job-form";
import { notificationKey } from "@/lib/notification-key";
import { notifyReview } from "@/lib/notify";
import { notifyAdmins } from "@/lib/notify-admins";
import type { UploadErrorKey } from "@/lib/uploads";
import { cleanText } from "@/lib/validation-rules";
import { deleteQueuedFiles } from "@/server/services/files";
import { tellAlerts } from "@/server/services/job-alerts";
import * as jobs from "@/server/services/own-jobs";
import { sendPush } from "@/server/services/push";
import type { Viewer } from "@/server/services/result";

export type JobFormState = {
  errors: Partial<Record<string, JobFormErrorKey | WorkplaceErrorKey | ImageErrorKey | UploadErrorKey | "tooManyJobs">>;
  // Echoed back so the form keeps what the user typed
  values: Record<string, string>;
} | undefined;

const FIELDS = [
  "employmentType", "title", "description", "requirements", "categoryId", "district", "locationId", "contactMethod", "contactPhone",
  "salaryMin", "salaryMax", "salaryPeriod", "workDate", "startTime", "durationHours", "workersNeeded", "payAmount", "payPeriod",
  "workplace", "latitude", "longitude",
];

function langOf(formData: FormData) {
  const lang = String(formData.get("lang") ?? "");
  return hasLocale(lang) ? lang : defaultLocale;
}

/** Whoever is logged in, or a redirect to where they can do it. */
async function requireUser(lang: string, back: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(back)}`);
  return user;
}

/** For everyone who is not an employer: that page explains who can post jobs */
const employersOnly = (lang: string): never => redirect(`/${lang}/jobs/new`);

const textValues = (formData: FormData) => Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "")]));

/** The pictures of the form. Job images are never refused with a CV's error */
const newImages = (user: Pick<Viewer, "id" | "role">, formData: FormData) => (room: number) =>
  readImages(user, "JOB_IMAGE", formData, room) as Promise<{ ids: string[] } | { error: ImageErrorKey | UploadErrorKey }>;

export async function createJob(_prev: JobFormState, formData: FormData): Promise<JobFormState> {
  const lang = langOf(formData);
  // Checked again here: the form being visible is not proof of permission
  const user = await requireUser(lang, `/${lang}/jobs/new`);
  const values = textValues(formData);
  const result = await jobs.createJob(user, values, newImages(user, formData));
  if (!result.ok) return result.reason === "employersOnly" ? employersOnly(lang) : { errors: result.errors, values };
  after(notifyAdmins);
  redirect(`/${lang}/my/jobs?created=1`);
}

/** Saves an edited job. What that means for a published one is decided in the service. */
export async function updateJob(jobId: string, _prev: JobFormState, formData: FormData): Promise<JobFormState> {
  const lang = langOf(formData);
  const user = await requireUser(lang, `/${lang}/jobs/${jobId}/edit`);
  const values = textValues(formData);
  const requested = new Set(formData.getAll("removeImage").map(String));
  const result = await jobs.updateJob(user, jobId, values, { removes: (id) => requested.has(id), readNew: newImages(user, formData) });
  if (!result.ok) {
    if (result.reason === "employersOnly") return employersOnly(lang);
    if (result.reason === "missing") redirect(`/${lang}/my/jobs`);
    // That pin is not where the work is, so the form does not get it back
    return { errors: result.errors, values: result.oldPin ? { ...values, latitude: "", longitude: "" } : values };
  }
  if (result.removed) after(deleteQueuedFiles);
  if (!result.live) after(notifyAdmins);
  redirect(`/${lang}/my/jobs?updated=${result.live ? "live" : "1"}`);
}

const pushClosed = (told: boolean) => {
  if (told) after(() => sendPush({ type: "JOB_CLOSED" }));
};

/** Employer closes their own published job ("worker found"). */
export async function closeOwnJob(formData: FormData) {
  const lang = langOf(formData);
  const user = await requireUser(lang, `/${lang}/my/jobs`);
  const result = await jobs.closeJob(user, String(formData.get("id") ?? ""));
  if (!result.ok) return employersOnly(lang);
  pushClosed(result.data.told);
  refresh();
}

/** Employer reopens a closed job, which an admin then reviews again. */
export async function reopenOwnJob(formData: FormData) {
  const lang = langOf(formData);
  const user = await requireUser(lang, `/${lang}/my/jobs`);
  const result = await jobs.reopenJob(user, String(formData.get("id") ?? ""));
  if (!result.ok) return employersOnly(lang);
  if (result.data.changed) after(notifyAdmins);
  refresh();
}

/** Employer marks their job as done. */
export async function completeOwnJob(formData: FormData) {
  const lang = langOf(formData);
  const user = await requireUser(lang, `/${lang}/my/jobs`);
  const result = await jobs.completeJob(user, String(formData.get("id") ?? ""));
  if (!result.ok) return employersOnly(lang);
  pushClosed(result.data.told);
  refresh();
}

export type ReactivateState = { errors: Partial<Record<"workDate", JobFormErrorKey>>; values: Record<string, string> } | undefined;

/** Employer puts an archived job back on the site; a one-day job needs a new date. */
export async function reactivateJob(_prev: ReactivateState, formData: FormData): Promise<ReactivateState> {
  const lang = langOf(formData);
  const user = await requireUser(lang, `/${lang}/my/jobs`);
  const values = { workDate: String(formData.get("workDate") ?? ""), startTime: String(formData.get("startTime") ?? "") };
  const result = await jobs.reactivateJob(user, String(formData.get("id") ?? ""), values);
  if (!result.ok) return result.code === "FORBIDDEN" ? employersOnly(lang) : { errors: { workDate: result.fields?.workDate as JobFormErrorKey }, values };
  refresh();
  return undefined;
}

async function requireAdmin(formData: FormData) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") redirect(`/${langOf(formData)}`);
  return user;
}

/**
 * Writes the admin's decision, with the employer's notification in place of the one about an earlier review. Nothing
 * happens when the job is no longer as `where` says.
 */
async function decide(id: string, where: Prisma.JobWhereInput, data: Prisma.JobUpdateManyMutationInput & { status: "ACTIVE" | "REJECTED" }) {
  const decided = await db.$transaction(async (tx) => {
    const { count } = await tx.job.updateMany({ where, data });
    if (count === 0) return false;
    const { expiresAt, company } = await tx.job.findUniqueOrThrow({ where: { id }, select: { expiresAt: true, company: { select: { ownerId: true } } } });
    const sendKey = notificationKey.jobReviewed(id);
    await tx.notification.deleteMany({ where: { sendKey } });
    // Approved after the work started: it is not on the site, which the notice would say. The next archive run tells the employer
    if (data.status === "ACTIVE" && expiresAt && expiresAt <= new Date()) return false;
    await tx.notification.create({ data: { type: data.status === "ACTIVE" ? "JOB_APPROVED" : "JOB_REJECTED", sendKey, jobId: id, userId: company.ownerId } });
    if (data.status === "ACTIVE") await tellAlerts(tx, id);
    return true;
  });
  if (!decided) return;
  after(() => notifyReview(id));
  if (data.status === "ACTIVE") after(() => sendPush({ type: "NEW_JOB" }));
}

/**
 * Admin approves or rejects a pending job. A rejection can carry a reason for the employer. `version` is the job as
 * the admin's page showed it: if the employer has saved it since, nothing is decided and the page shows the new text.
 */
export async function reviewJob(formData: FormData) {
  await requireAdmin(formData);
  const id = String(formData.get("id") ?? "");
  const approve = formData.get("decision") === "approve";
  const reason = cleanText(String(formData.get("reason") ?? "")).slice(0, 300) || null;
  const version = new Date(String(formData.get("version") ?? ""));
  // Only pending jobs can be reviewed, so a double click cannot flip a decision
  const reviewed = { id, status: "PENDING", ...(Number.isNaN(version.getTime()) ? {} : { updatedAt: version }) } as const;
  if (!approve) {
    await decide(id, reviewed, { status: "REJECTED", rejectReason: reason });
    refresh();
    return;
  }
  const job = await db.job.findFirst({ where: reviewed, select: { employmentType: true, expiresAt: true } });
  if (!job) return refresh();
  const now = new Date();
  // A monthly job starts its month now, unless an edit of a published job is being approved while its
  // month is still running. A one-day job's end was set from its dates when it was saved
  const renew = job.employmentType !== "ONE_DAY" && (!job.expiresAt || job.expiresAt <= now);
  await decide(id, reviewed, { status: "ACTIVE", rejectReason: null, archivedAt: null, ...(renew ? { publishedAt: now, expiresAt: monthlyExpiry(now) } : {}) });
  refresh();
}

/**
 * Admin takes a job off the site, e.g. after a complaint. An archived one too: its employer could otherwise put it back
 * without a review (reactivateJob), while a closed one is reviewed again (reopenOwnJob).
 */
export async function closeJob(formData: FormData) {
  await requireAdmin(formData);
  const { told } = await jobs.endJob({ id: String(formData.get("id") ?? ""), status: { in: ["ACTIVE", "ARCHIVED"] } }, { status: "CLOSED" });
  pushClosed(told);
  refresh();
}

/** Admin blocks or unblocks a user. Blocked users are logged out everywhere; admins cannot be blocked. */
export async function setUserBlocked(formData: FormData) {
  await requireAdmin(formData);
  const id = String(formData.get("id") ?? "");
  const block = formData.get("block") === "1";
  const { count } = await db.user.updateMany({
    where: { id, role: { not: "ADMIN" } },
    data: { blockedAt: block ? new Date() : null },
  });
  if (block && count > 0) await db.session.deleteMany({ where: { userId: id } });
  refresh();
}
