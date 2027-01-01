"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { readImages } from "@/lib/form-files";
import { MAX_JOB_IMAGES, type ImageErrorKey } from "@/lib/images";
import { monthlyExpiry, oneDayExpiry } from "@/lib/job-expiry";
import { parseJobForm, parseWorkplace, parseWorkStart, type JobFormErrorKey, type WorkplaceErrorKey } from "@/lib/job-form";
import { notificationKey } from "@/lib/notification-key";
import { notifyReview } from "@/lib/notify";
import { notifyAdmins } from "@/lib/notify-admins";
import type { UploadErrorKey } from "@/lib/uploads";
import { cleanText } from "@/lib/validation-rules";
import { deleteQueuedFiles } from "@/server/services/files";
import { tellAlerts } from "@/server/services/job-alerts";
import { workStarted } from "@/server/services/job-search";
import { sendPush } from "@/server/services/push";
import { checkLimits, giveBack } from "@/server/services/rate-limit";
import { isOldPin, positionOfEditedJob, positionOfJob } from "@/server/services/job-positions";
import { withUploads } from "@/server/services/uploads";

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

/** The logged-in employer's company, or a redirect to where they can sort it out. */
async function requireEmployer(lang: string, back: string) {
  // Re-check the session here: the form being visible is not proof of permission
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(back)}`);
  const company = user.role === "EMPLOYER" ? await db.company.findUnique({ where: { ownerId: user.id } }) : null;
  if (!company) redirect(`/${lang}/jobs/new`);
  return { user, company };
}

/** Validates the job form; returns the data to save, or the state to show the form again. */
const textValues = (formData: FormData) => Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "")]));

async function readJobForm(formData: FormData) {
  const values = textValues(formData);
  const result = parseJobForm(values);
  const where = parseWorkplace(values);
  if (!result.success || "error" in where) {
    return { state: { errors: { ...(result.success ? {} : result.errors), ...("error" in where ? { workplace: where.error } : {}) }, values } satisfies JobFormState };
  }

  // Ids come from the browser, so make sure they exist
  const [category, location] = await Promise.all([
    db.category.findUnique({ where: { id: result.data.categoryId } }),
    db.location.findUnique({ where: { id: result.data.locationId } }),
  ]);
  if (!category) return { state: { errors: { categoryId: "categoryRequired" }, values } satisfies JobFormState };
  if (!location) return { state: { errors: { locationId: "locationRequired" }, values } satisfies JobFormState };
  return { data: result.data, workplace: where.workplace };
}

/** The form again, with a problem of its images. Job images are never refused with a CV's error. */
const imageProblem = (formData: FormData, error: string): JobFormState => ({ errors: { images: error as ImageErrorKey | UploadErrorKey }, values: textValues(formData) });

export async function createJob(_prev: JobFormState, formData: FormData): Promise<JobFormState> {
  const lang = langOf(formData);
  const { user, company } = await requireEmployer(lang, `/${lang}/jobs/new`);
  const form = await readJobForm(formData);
  if (!form.data) return form.state;
  const images = await readImages(user, "JOB_IMAGE", formData, MAX_JOB_IMAGES);
  if ("error" in images) return imageProblem(formData, images.error);

  // Only a job that would be saved counts, not each try with a mistake in the form
  const limited = await checkLimits([["jobDay", user.id]], "tooManyRequests");
  if (limited) return { errors: { form: "tooManyJobs" }, values: textValues(formData) };

  // Job and images are written together, so a job never ends up with half its images
  const position = await positionOfJob(company, form.data.locationId, form.workplace);
  const saved = await withUploads(user, "JOB_IMAGE", images.ids, (tx, files) =>
    tx.job.create({
      data: {
        ...form.data,
        ...position,
        companyId: company.id,
        status: "PENDING",
        images: { create: files.map(({ storageKey, mimeType, size }, position) => ({ storageKey, mimeType, size, position })) },
      },
      select: { id: true },
    }),
  );
  if (!saved.ok) {
    await giveBack("jobDay", user.id);
    return imageProblem(formData, "uploadInvalid");
  }
  after(notifyAdmins);
  redirect(`/${lang}/my/jobs?created=1`);
}

/** What an admin reads before a job is published, besides its pictures */
const REVIEWED = ["employmentType", "title", "description", "requirements", "categoryId", "contactMethod", "contactPhone"] as const;
const REVIEWED_FIELDS = { employmentType: true, title: true, description: true, requirements: true, categoryId: true, contactMethod: true, contactPhone: true } as const satisfies Record<(typeof REVIEWED)[number], true>;

/**
 * Saves an edited job. A new text, picture, category or contact sends it back to admin review, so an approved job
 * cannot be changed into something else. A published one stays on the site when only its pay, time or place changes.
 * A completed job is final: editing it would take it out of COMPLETED and close its reviews.
 */
export async function updateJob(jobId: string, _prev: JobFormState, formData: FormData): Promise<JobFormState> {
  const lang = langOf(formData);
  const { user, company } = await requireEmployer(lang, `/${lang}/jobs/${jobId}/edit`);
  // companyId in the filter: employers can only change their own jobs
  const job = await db.job.findFirst({
    where: { id: jobId, companyId: company.id, status: { not: "COMPLETED" } },
    select: { ...REVIEWED_FIELDS, status: true, expiresAt: true, workStart: true, locationId: true, latitude: true, longitude: true, geoSource: true, images: { select: { id: true, position: true }, orderBy: { position: "asc" } } },
  });
  if (!job) redirect(`/${lang}/my/jobs`);

  const form = await readJobForm(formData);
  if (!form.data) return form.state;
  if (form.workplace && isOldPin(job, form.data.locationId, form.workplace)) {
    return { errors: { workplace: "pinRequired" }, values: { ...textValues(formData), latitude: "", longitude: "" } };
  }
  // Only this job's own images can be removed; ids from the browser are matched against them
  const requested = new Set(formData.getAll("removeImage").map(String));
  const remove = job.images.filter((i) => requested.has(i.id)).map((i) => i.id);
  const kept = job.images.length - remove.length;
  const images = await readImages(user, "JOB_IMAGE", formData, MAX_JOB_IMAGES - kept);
  if ("error" in images) return imageProblem(formData, images.error);

  const reviewed = REVIEWED.some((field) => job[field] !== form.data[field]) || images.ids.length > 0;
  const staysLive = !reviewed && job.status === "ACTIVE" && !!job.expiresAt && job.expiresAt > new Date();

  const next = (job.images.at(-1)?.position ?? -1) + 1;
  const position = await positionOfEditedJob(company, job, form.data.locationId, form.workplace);
  const saved = await withUploads(user, "JOB_IMAGE", images.ids, (tx, files) =>
    tx.job.update({
      // Checked again here: the job may have been completed while the form was being filled in
      where: { id: jobId, status: staysLive ? "ACTIVE" : { not: "COMPLETED" } },
      data: {
        ...form.data,
        // A one-day job turned into a monthly one starts its month at approval; a monthly one keeps its month
        ...(job.employmentType === "ONE_DAY" && form.data.employmentType !== "ONE_DAY" ? { expiresAt: null, publishedAt: null } : {}),
        // Another day for work that has started, as in reactivateJob: whoever was hired before worked on the earlier one (src/lib/hires.ts)
        ...(job.employmentType === "ONE_DAY" && form.data.employmentType === "ONE_DAY" && job.workStart && job.workStart <= new Date() ? { publishedAt: new Date() } : {}),
        ...position,
        ...(staysLive ? {} : { status: "PENDING", rejectReason: null }),
        images: {
          deleteMany: { id: { in: remove } },
          create: files.map(({ storageKey, mimeType, size }, i) => ({ storageKey, mimeType, size, position: next + i })),
        },
      },
      select: { id: true },
    }),
  );
  if (!saved.ok) return imageProblem(formData, "uploadInvalid");
  if (remove.length > 0) after(deleteQueuedFiles);
  if (!staysLive) after(notifyAdmins);
  redirect(`/${lang}/my/jobs?updated=${staysLive ? "live" : "1"}`);
}

/** Takes a job off the site, and tells the applicants who are still waiting for an answer: nobody else would. */
async function endJob(where: Prisma.JobWhereInput & { id: string }, data: { status: "CLOSED" } | { status: "COMPLETED"; completedAt: Date }) {
  const told = await db.$transaction(async (tx) => {
    const { count } = await tx.job.updateMany({ where, data });
    if (count === 0) return 0;
    const waiting = await tx.application.findMany({ where: { jobId: where.id, status: { in: ["NEW", "REVIEWED"] }, user: { deletedAt: null } }, select: { id: true, userId: true } });
    const created = await tx.notification.createMany({
      data: waiting.map(({ id, userId }) => ({ type: "JOB_CLOSED" as const, sendKey: notificationKey.jobClosed(id), jobId: where.id, userId })),
      skipDuplicates: true,
    });
    return created.count;
  });
  if (told > 0) after(() => sendPush({ type: "JOB_CLOSED" }));
}

/** Employer closes their own published job ("worker found"). */
export async function closeOwnJob(formData: FormData) {
  const lang = langOf(formData);
  const { company } = await requireEmployer(lang, `/${lang}/my/jobs`);
  await endJob({ id: String(formData.get("id") ?? ""), companyId: company.id, status: "ACTIVE" }, { status: "CLOSED" });
  refresh();
}

/**
 * Employer reopens a closed job. It goes through admin review again: the job may
 * have been taken down by an admin, and closing must not be a way around that.
 * Not a one-day job whose work has started: nobody could apply. Editing gives it a new date.
 */
export async function reopenOwnJob(formData: FormData) {
  const lang = langOf(formData);
  const { company } = await requireEmployer(lang, `/${lang}/my/jobs`);
  const { count } = await db.job.updateMany({
    where: { id: String(formData.get("id") ?? ""), companyId: company.id, status: "CLOSED", NOT: workStarted(new Date()) },
    data: { status: "PENDING" },
  });
  if (count > 0) after(notifyAdmins);
  refresh();
}

/**
 * Employer marks their job as done. Reviews then open between the employer and the workers they accepted.
 * Only published, closed or archived jobs can be completed; a completed job leaves the public listings.
 */
export async function completeOwnJob(formData: FormData) {
  const lang = langOf(formData);
  const { company } = await requireEmployer(lang, `/${lang}/my/jobs`);
  await endJob(
    { id: String(formData.get("id") ?? ""), companyId: company.id, status: { in: ["ACTIVE", "CLOSED", "ARCHIVED"] } },
    { status: "COMPLETED", completedAt: new Date() },
  );
  refresh();
}

export type ReactivateState = { errors: Partial<Record<"workDate", JobFormErrorKey>>; values: Record<string, string> } | undefined;

// Archived, or past its end and waiting for the archive run
const expired = (now: Date) => ({ OR: [{ status: "ARCHIVED" as const }, { status: "ACTIVE" as const, expiresAt: { lte: now } }] });

/**
 * Employer puts an archived job back on the site, with a new listing period. Its content was approved
 * before and is unchanged, so it goes live without a new review. Full-time / part-time: one month from now.
 * One-day: until the new start of the work, which must be in the future.
 */
export async function reactivateJob(_prev: ReactivateState, formData: FormData): Promise<ReactivateState> {
  const lang = langOf(formData);
  const { company } = await requireEmployer(lang, `/${lang}/my/jobs`);
  const now = new Date();
  const id = String(formData.get("id") ?? "");
  const job = await db.job.findFirst({ where: { id, companyId: company.id, ...expired(now) }, select: { employmentType: true } });
  if (!job) {
    refresh();
    return undefined;
  }

  let listing: { expiresAt: Date; workStart?: Date };
  if (job.employmentType === "ONE_DAY") {
    const values = { workDate: String(formData.get("workDate") ?? ""), startTime: String(formData.get("startTime") ?? "") };
    const start = parseWorkStart(values.workDate, values.startTime, now);
    if ("error" in start) return { errors: { workDate: start.error }, values };
    listing = { workStart: start.workStart, expiresAt: oneDayExpiry(start.workStart) };
  } else {
    listing = { expiresAt: monthlyExpiry(now) };
  }

  // The same conditions again: a double click or a second tab cannot reactivate it twice
  await db.job.updateMany({
    where: { id, companyId: company.id, ...expired(now) },
    data: { ...listing, status: "ACTIVE", publishedAt: now, archivedAt: null },
  });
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
  await endJob({ id: String(formData.get("id") ?? ""), status: { in: ["ACTIVE", "ARCHIVED"] } }, { status: "CLOSED" });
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
