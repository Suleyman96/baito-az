import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { MAX_JOB_IMAGES } from "@/lib/images";
import { monthlyExpiry, oneDayExpiry } from "@/lib/job-expiry";
import { parseJobForm, parseWorkplace, parseWorkStart, type JobFormData, type JobFormErrorKey, type WorkplaceErrorKey } from "@/lib/job-form";
import { notificationKey } from "@/lib/notification-key";
import { workStarted } from "./job-search";
import { isOldPin, positionOfEditedJob, positionOfJob, type Workplace } from "./job-positions";
import { checkLimits, giveBack } from "./rate-limit";
import { fail, failForm, ok, type Result, type Viewer } from "./result";
import { withUploads } from "./uploads";

// What an employer does with their own jobs, for the website's forms and the API. A new or changed text is read by an
// admin before it is on the site. Jobs are always looked for through the employer's own company.

type Person = Pick<Viewer, "id" | "role">;

/** The employer's company; none for anyone else */
const findCompany = async ({ id, role }: Person) => (role === "EMPLOYER" ? db.company.findUnique({ where: { ownerId: id } }) : null);
const notEmployer = () => failForm("FORBIDDEN", "employersOnly");

/** The values of the job form as the website sends them: texts, "" = not given. The keys are those of parseJobForm and parseWorkplace */
export type JobFormValues = Record<string, string>;
/** The new pictures, as ids of completed uploads. Called once the form is right, with how many still fit */
export type ReadNewImages<Problem extends string> = (room: number) => Promise<{ ids: string[] } | { error: Problem }>;
/** A problem of the form, by its field: `images` for the pictures and `form` for the limit */
export type JobProblem<Problem extends string> = { ok: false; reason: "employersOnly" | "missing" | "invalid" | "tooMany"; errors: Partial<Record<string, JobFormErrorKey | WorkplaceErrorKey | "tooManyJobs" | "uploadInvalid" | Problem>>; /** The pin sent is the job's old one, in another place */ oldPin?: boolean; retryAfterSeconds?: number };

const refused = (reason: "employersOnly" | "missing") => ({ ok: false as const, reason, errors: {} });
const invalid = <Key extends string>(field: string, key: Key) => ({ ok: false as const, reason: "invalid" as const, errors: { [field]: key } as Partial<Record<string, Key>> });

async function checkForm(values: JobFormValues): Promise<{ ok: true; data: JobFormData; workplace?: Workplace } | JobProblem<never>> {
  const form = parseJobForm(values);
  const where = parseWorkplace(values);
  if (!form.success || "error" in where) {
    return { ok: false, reason: "invalid", errors: { ...(form.success ? {} : form.errors), ...("error" in where ? { workplace: where.error } : {}) } };
  }
  // Ids come from outside, so make sure they exist
  const [category, location] = await Promise.all([
    db.category.findUnique({ where: { id: form.data.categoryId }, select: { id: true } }),
    db.location.findUnique({ where: { id: form.data.locationId }, select: { id: true } }),
  ]);
  if (!category) return invalid("categoryId", "categoryRequired");
  if (!location) return invalid("locationId", "locationRequired");
  return { ok: true, data: form.data, workplace: where.workplace };
}

/** Saves a new job, which waits for an admin. After its answer the caller runs notifyAdmins. */
export async function createJob<Problem extends string>(viewer: Person, values: JobFormValues, readImages: ReadNewImages<Problem>): Promise<{ ok: true; id: string } | JobProblem<Problem>> {
  const company = await findCompany(viewer);
  if (!company) return refused("employersOnly");
  const form = await checkForm(values);
  if (!form.ok) return form;
  const images = await readImages(MAX_JOB_IMAGES);
  if ("error" in images) return invalid("images", images.error);

  // Only a job that would be saved counts, not each try with a mistake in the form
  const limited = await checkLimits([["jobDay", viewer.id]], "tooManyRequests");
  if (limited) return { ok: false, reason: "tooMany", errors: { form: "tooManyJobs" }, retryAfterSeconds: limited.retryAfterSeconds };

  // Job and images are written together, so a job never ends up with half its images
  const position = await positionOfJob(company, form.data.locationId, form.workplace);
  const saved = await withUploads(viewer, "JOB_IMAGE", images.ids, (tx, files) =>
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
    await giveBack("jobDay", viewer.id);
    return invalid("images", "uploadInvalid");
  }
  return { ok: true, id: saved.data.id };
}

/** What an admin reads before a job is published, besides its pictures */
const REVIEWED = ["employmentType", "title", "description", "requirements", "categoryId", "contactMethod", "contactPhone"] as const;
const REVIEWED_FIELDS = { employmentType: true, title: true, description: true, requirements: true, categoryId: true, contactMethod: true, contactPhone: true } as const satisfies Record<(typeof REVIEWED)[number], true>;

/**
 * Saves an edited job. A new text, picture, category or contact sends it back to admin review, so an approved job
 * cannot be changed into something else. A published one stays on the site (`live`) when only its pay, time or place
 * changes. A completed job is final: editing it would take it out of COMPLETED and close its reviews.
 * After its answer the caller runs deleteQueuedFiles if pictures were `removed`, and notifyAdmins unless it is `live`.
 */
export async function updateJob<Problem extends string>(
  viewer: Person,
  jobId: string,
  values: JobFormValues,
  { removes, readNew }: { /** Which of the job's own pictures go */ removes: (imageId: string) => boolean; readNew: ReadNewImages<Problem> },
): Promise<{ ok: true; live: boolean; removed: boolean } | JobProblem<Problem>> {
  const company = await findCompany(viewer);
  if (!company) return refused("employersOnly");
  // companyId in the filter: employers can only change their own jobs
  const job = await db.job.findFirst({
    where: { id: jobId, companyId: company.id, status: { not: "COMPLETED" } },
    select: { ...REVIEWED_FIELDS, status: true, expiresAt: true, workStart: true, locationId: true, latitude: true, longitude: true, geoSource: true, images: { select: { id: true, position: true }, orderBy: { position: "asc" } } },
  });
  if (!job) return refused("missing");

  const form = await checkForm(values);
  if (!form.ok) return form;
  if (form.workplace && isOldPin(job, form.data.locationId, form.workplace)) return { ...invalid("workplace", "pinRequired"), oldPin: true };
  const remove = job.images.filter(({ id }) => removes(id)).map(({ id }) => id);
  const images = await readNew(MAX_JOB_IMAGES - (job.images.length - remove.length));
  if ("error" in images) return invalid("images", images.error);

  const reviewed = REVIEWED.some((field) => job[field] !== form.data[field]) || images.ids.length > 0;
  const live = !reviewed && job.status === "ACTIVE" && !!job.expiresAt && job.expiresAt > new Date();

  const next = (job.images.at(-1)?.position ?? -1) + 1;
  const position = await positionOfEditedJob(company, job, form.data.locationId, form.workplace);
  const saved = await withUploads(viewer, "JOB_IMAGE", images.ids, (tx, files) =>
    tx.job.update({
      // Checked again here: the job may have been completed while the form was being filled in
      where: { id: jobId, status: live ? "ACTIVE" : { not: "COMPLETED" } },
      data: {
        ...form.data,
        // A one-day job turned into a monthly one starts its month at approval; a monthly one keeps its month
        ...(job.employmentType === "ONE_DAY" && form.data.employmentType !== "ONE_DAY" ? { expiresAt: null, publishedAt: null } : {}),
        // Another day for work that has started, as in reactivateJob: whoever was hired before worked on the earlier one (src/lib/hires.ts)
        ...(job.employmentType === "ONE_DAY" && form.data.employmentType === "ONE_DAY" && job.workStart && job.workStart <= new Date() ? { publishedAt: new Date() } : {}),
        ...position,
        ...(live ? {} : { status: "PENDING", rejectReason: null }),
        images: {
          deleteMany: { id: { in: remove } },
          create: files.map(({ storageKey, mimeType, size }, i) => ({ storageKey, mimeType, size, position: next + i })),
        },
      },
      select: { id: true },
    }),
  );
  return saved.ok ? { ok: true, live, removed: remove.length > 0 } : invalid("images", "uploadInvalid");
}

/**
 * Takes a job off the site, and tells the applicants who are still waiting for an answer: nobody else would.
 * When someone was `told`, the caller runs sendPush({ type: "JOB_CLOSED" }) after its answer.
 */
export function endJob(where: Prisma.JobWhereInput & { id: string }, data: { status: "CLOSED" } | { status: "COMPLETED"; completedAt: Date }): Promise<{ changed: boolean; told: boolean }> {
  return db.$transaction(async (tx) => {
    const { count } = await tx.job.updateMany({ where, data });
    if (count === 0) return { changed: false, told: false };
    const waiting = await tx.application.findMany({ where: { jobId: where.id, status: { in: ["NEW", "REVIEWED"] }, user: { deletedAt: null } }, select: { id: true, userId: true } });
    const created = await tx.notification.createMany({
      data: waiting.map(({ id, userId }) => ({ type: "JOB_CLOSED" as const, sendKey: notificationKey.jobClosed(id), jobId: where.id, userId })),
      skipDuplicates: true,
    });
    return { changed: true, told: created.count > 0 };
  });
}

type Changed<Data = object> = Result<{ changed: boolean } & Data, "employersOnly">;

/** The employer closes their published job ("worker found"). `told` as in endJob. */
export async function closeJob(viewer: Person, id: string): Promise<Changed<{ told: boolean }>> {
  const company = await findCompany(viewer);
  if (!company) return notEmployer();
  return ok(await endJob({ id, companyId: company.id, status: "ACTIVE" }, { status: "CLOSED" }));
}

/**
 * The employer reopens a closed job. It goes through admin review again: the job may have been taken down by an admin,
 * and closing must not be a way around that. Not a one-day job whose work has started: nobody could apply. Editing
 * gives it a new date. When it `changed`, the caller runs notifyAdmins after its answer.
 */
export async function reopenJob(viewer: Person, id: string): Promise<Changed> {
  const company = await findCompany(viewer);
  if (!company) return notEmployer();
  const { count } = await db.job.updateMany({ where: { id, companyId: company.id, status: "CLOSED", NOT: workStarted(new Date()) }, data: { status: "PENDING" } });
  return ok({ changed: count > 0 });
}

/**
 * The employer marks their job as done. Reviews then open between the employer and the workers they accepted. Only
 * published, closed or archived jobs can be completed; a completed job leaves the public listings. `told` as in endJob.
 */
export async function completeJob(viewer: Person, id: string): Promise<Changed<{ told: boolean }>> {
  const company = await findCompany(viewer);
  if (!company) return notEmployer();
  return ok(await endJob({ id, companyId: company.id, status: { in: ["ACTIVE", "CLOSED", "ARCHIVED"] } }, { status: "COMPLETED", completedAt: new Date() }));
}

// Archived, or past its end and waiting for the archive run
const expired = (now: Date) => ({ OR: [{ status: "ARCHIVED" as const }, { status: "ACTIVE" as const, expiresAt: { lte: now } }] });

/**
 * The employer puts an archived job back on the site, with a new listing period. Its content was approved before and is
 * unchanged, so it goes live without a new review. Full-time / part-time: one month from now. One-day: until the new
 * start of the work, which must be in the future.
 */
export async function reactivateJob(viewer: Person, id: string, { workDate, startTime }: { workDate: string; startTime: string }): Promise<Result<{ changed: boolean }, "employersOnly" | JobFormErrorKey>> {
  const company = await findCompany(viewer);
  if (!company) return notEmployer();
  const now = new Date();
  const archived = { id, companyId: company.id, ...expired(now) };
  const job = await db.job.findFirst({ where: archived, select: { employmentType: true } });
  if (!job) return ok({ changed: false });

  let listing: { expiresAt: Date; workStart?: Date };
  if (job.employmentType === "ONE_DAY") {
    const start = parseWorkStart(workDate, startTime, now);
    if ("error" in start) return fail("VALIDATION", { workDate: start.error });
    listing = { workStart: start.workStart, expiresAt: oneDayExpiry(start.workStart) };
  } else {
    listing = { expiresAt: monthlyExpiry(now) };
  }

  // The same conditions again: a double click or a second tab cannot reactivate it twice
  const { count } = await db.job.updateMany({ where: archived, data: { ...listing, status: "ACTIVE", publishedAt: now, archivedAt: null } });
  return ok({ changed: count > 0 });
}
