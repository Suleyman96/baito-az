import "server-only";
import type { CreateJobBody, endpoints, JobForm, OwnJob, OwnJobDetail, OwnJobsPage } from "@baito/contracts";
import type { z } from "zod";
import { shownStatus } from "@/components/jobs/job-status";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { bakuDate, lastListedDay } from "@/lib/job-expiry";
import { jobToFormValues } from "@/lib/job-form";
import { reviewed } from "@/lib/jobs";
import { getJobIdsToReview } from "@/lib/review-queries";
import { apiImage } from "./job-view";
import { markRead } from "./notifications";
import * as jobs from "./own-jobs";
import { readCursor, toPage, type PageQuery } from "./pages";
import { fail, failForm, ok, type Failure, type Result, type Viewer } from "./result";

// How the API shows an employer's own jobs and reads their job form; the rules are in own-jobs.ts

type Person = Pick<Viewer, "id" | "role">;
type CreateBody = z.output<(typeof endpoints)["createJob"]["body"]>;
type UpdateBody = z.output<(typeof endpoints)["updateJob"]["body"]>;

const ownJobSelect = {
  id: true, title: true, employmentType: true, status: true, rejectReason: true, salaryMin: true, salaryMax: true, payPeriod: true,
  workStart: true, durationHours: true, workersNeeded: true, createdAt: true, expiresAt: true, archivedAt: true,
  category: { select: { slug: true } },
  location: { select: { id: true, name: true, district: { select: { slug: true } } } },
  images: { select: { id: true }, orderBy: { position: "asc" } },
  applications: { select: { status: true } },
  // Whether they have seen the admin's decision
  notifications: { where: reviewed, select: { readAt: true } },
} as const satisfies Prisma.JobSelect;
type OwnJobRow = Prisma.JobGetPayload<{ select: typeof ownJobSelect }>;

/** The same marks and buttons as on the website's page of own jobs */
function toOwnJob(job: OwnJobRow, toReview: Set<string>, now: Date): OwnJob {
  const status = shownStatus(job, now);
  const started = job.employmentType === "ONE_DAY" && job.workStart !== null && job.workStart <= now;
  const count = (...statuses: string[]) => job.applications.filter((application) => statuses.includes(application.status)).length;
  return {
    id: job.id,
    title: job.title,
    employmentType: job.employmentType,
    category: job.category.slug,
    place: { district: job.location.district.slug, locationId: job.location.id, name: job.location.name },
    pay: { min: job.salaryMin, max: job.salaryMax, period: job.payPeriod },
    workStart: job.workStart?.toISOString() ?? null,
    durationHours: job.durationHours,
    workersNeeded: job.workersNeeded,
    image: job.images[0] ? apiImage(job.images[0].id) : null,
    createdAt: job.createdAt.toISOString(),
    status,
    rejectReason: status === "REJECTED" ? job.rejectReason : null,
    lastDay: status === "ACTIVE" && job.expiresAt ? lastListedDay(job.expiresAt) : null,
    archivedOn: status === "ARCHIVED" ? bakuDate(job.archivedAt ?? job.expiresAt ?? now) : null,
    // After an edit the decision is no longer about this text
    newDecision: status !== "PENDING" && job.notifications.some(({ readAt }) => readAt === null),
    applications: { total: job.applications.length, new: count("NEW"), unanswered: count("NEW", "REVIEWED") },
    can: {
      edit: status !== "COMPLETED",
      close: status === "ACTIVE",
      reopen: status === "CLOSED" && !started,
      reactivate: status === "ARCHIVED",
      complete: status === "ACTIVE" || status === "CLOSED" || status === "ARCHIVED",
      review: toReview.has(job.id),
    },
  };
}

/** The list and the page of a job show what an admin decided, and that it was archived */
const markJobsSeen = (viewer: Person, ids: string[]) => markRead(viewer, { type: { in: [...reviewed.type.in, "JOB_ARCHIVED"] }, jobId: { in: ids } });

/** GET /me/jobs: every job of the employer, newest first. Decisions about the returned ones count as seen from then on. */
export async function listOwnJobs(viewer: Person, query: PageQuery, now = new Date()): Promise<Result<OwnJobsPage>> {
  const cursor = readCursor(query);
  if (!cursor.ok) return cursor;
  const after = cursor.data;
  const [rows, toReview] = await Promise.all([
    db.job.findMany({
      where: { company: { ownerId: viewer.id }, ...(after ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      select: ownJobSelect,
    }),
    getJobIdsToReview(viewer),
  ]);
  const page = toPage(rows, query.limit, (row) => row, (row) => toOwnJob(row, toReview, now));
  await markJobsSeen(viewer, page.items.map(({ id }) => id));
  return ok(page);
}

async function findOwnJob(viewer: Person, id: string, now = new Date()): Promise<OwnJob | null> {
  const [row, toReview] = await Promise.all([db.job.findFirst({ where: { id, company: { ownerId: viewer.id } }, select: ownJobSelect }), getJobIdsToReview(viewer)]);
  return row && toOwnJob(row, toReview, now);
}

const numberOrNull = (value: string | undefined) => (value ? Number(value) : null);

/** The website's form values as the contract has them */
function toJobForm(values: Record<string, string>, category: string): JobForm {
  const { workplace, latitude, longitude } = values;
  return {
    employmentType: values.employmentType as JobForm["employmentType"],
    title: values.title,
    description: values.description,
    requirements: values.requirements || null,
    category,
    district: values.district,
    locationId: Number(values.locationId),
    workplace: workplace === "PIN" ? { kind: "PIN", latitude: Number(latitude), longitude: Number(longitude) } : { kind: workplace === "COMPANY" ? "COMPANY" : "PLACE" },
    contactMethod: values.contactMethod as JobForm["contactMethod"],
    contactPhone: values.contactPhone ?? null,
    payMin: numberOrNull(values.payAmount ?? values.salaryMin),
    payMax: numberOrNull(values.salaryMax),
    payPeriod: (values.payPeriod ?? values.salaryPeriod) as JobForm["payPeriod"],
    workDate: values.workDate || null,
    startTime: values.startTime || null,
    durationHours: numberOrNull(values.durationHours),
    workersNeeded: numberOrNull(values.workersNeeded),
  };
}

/** GET /me/jobs/{id}, with the values of its form for editing it or for a copy. */
export async function getOwnJob(viewer: Person, id: string, { purpose }: { purpose: "edit" | "copy" }): Promise<Result<OwnJobDetail>> {
  const [job, row] = await Promise.all([
    findOwnJob(viewer, id),
    db.job.findFirst({
      where: { id, company: { ownerId: viewer.id } },
      include: { category: { select: { slug: true } }, location: { include: { district: true } }, company: { select: { nameKey: true } }, images: { select: { id: true }, orderBy: { position: "asc" } } },
    }),
  ]);
  if (!job || !row) return fail("NOT_FOUND");
  await markJobsSeen(viewer, [id]);
  return ok({ ...job, images: row.images.map((image) => apiImage(image.id)), form: toJobForm(jobToFormValues(row, { copy: purpose === "copy" }), row.category.slug) });
}

/** The body as the values of the website's form, so both are checked by the same code */
async function toFormValues(body: CreateBody): Promise<jobs.JobFormValues> {
  const category = await db.category.findUnique({ where: { slug: body.category }, select: { id: true } });
  const number = (value: number | null) => (value === null ? "" : String(value));
  const { workplace } = body;
  return {
    employmentType: body.employmentType,
    title: body.title,
    description: body.description,
    requirements: body.requirements,
    categoryId: number(category?.id ?? null),
    locationId: number(body.locationId),
    contactMethod: body.contactMethod,
    contactPhone: body.contactPhone,
    ...(body.employmentType === "ONE_DAY"
      ? { payAmount: number(body.payMin), payPeriod: body.payPeriod }
      : { salaryMin: number(body.payMin), salaryMax: number(body.payMax), salaryPeriod: body.payPeriod }),
    workDate: body.workDate,
    startTime: body.startTime,
    durationHours: number(body.durationHours),
    workersNeeded: number(body.workersNeeded),
    ...(workplace ? { workplace: workplace.kind } : {}),
    ...(workplace?.kind === "PIN" ? { latitude: String(workplace.latitude), longitude: String(workplace.longitude) } : {}),
  };
}

/** Where the website's form has another name for a field */
const FIELD_NAMES: Record<string, keyof CreateJobBody> = { categoryId: "category", salaryMin: "payMin", payAmount: "payMin", salaryMax: "payMax", images: "imageUploadIds" };

const CODES = { employersOnly: "FORBIDDEN", missing: "NOT_FOUND", invalid: "VALIDATION", tooMany: "RATE_LIMITED" } as const;

function toFailure({ reason, errors, retryAfterSeconds }: jobs.JobProblem<"imagesTooMany">): Failure {
  if (reason === "employersOnly") return failForm("FORBIDDEN", "employersOnly");
  const fields = Object.fromEntries(Object.entries(errors).map(([field, key]) => [FIELD_NAMES[field] ?? field, key]));
  return { ...fail(CODES[reason], reason === "missing" ? undefined : fields), retryAfterSeconds };
}

const readUploads =
  (ids: string[]): jobs.ReadNewImages<"imagesTooMany"> =>
  async (room) => (ids.length > room ? { error: "imagesTooMany" } : { ids });

/** After a change: the job as it is now. `done` says whether it is as the employer wanted it, also when an earlier request did that */
async function afterChange(viewer: Person, id: string, done: (job: OwnJob) => boolean): Promise<Result<OwnJob>> {
  const job = await findOwnJob(viewer, id);
  if (!job) return fail("NOT_FOUND");
  return done(job) ? ok(job) : failForm("CONFLICT", "jobChanged");
}

/** POST /me/jobs. The caller runs notifyAdmins after its answer. */
export async function createOwnJob(viewer: Person, body: CreateBody): Promise<Result<OwnJob>> {
  const created = await jobs.createJob(viewer, await toFormValues(body), readUploads(body.imageUploadIds));
  return created.ok ? afterChange(viewer, created.id, () => true) : toFailure(created);
}

/** PUT /me/jobs/{id}. What the caller does after its answer: see updateJob in own-jobs.ts. */
export async function updateOwnJob(viewer: Person, id: string, body: UpdateBody): Promise<Result<{ job: OwnJob; live: boolean; removed: boolean }>> {
  const { imageIds } = body;
  const updated = await jobs.updateJob(viewer, id, await toFormValues(body), { removes: (imageId) => !!imageIds && !imageIds.includes(imageId), readNew: readUploads(body.imageUploadIds) });
  // A completed job is the employer's own, but final
  if (!updated.ok) return updated.reason === "missing" ? ((await findOwnJob(viewer, id)) ? failForm("CONFLICT", "jobChanged") : fail("NOT_FOUND")) : toFailure(updated);
  const job = await afterChange(viewer, id, () => true);
  return job.ok ? ok({ job: job.data, live: updated.live, removed: updated.removed }) : job;
}

const STATUS_AFTER = { close: "CLOSED", reopen: "PENDING", complete: "COMPLETED", reactivate: "ACTIVE" } as const;

/** The answer to closing, reopening, completing or reactivating a job. Repeating a request that was done gives the same answer. */
export const toChangedJob = (viewer: Person, id: string, action: keyof typeof STATUS_AFTER) => afterChange(viewer, id, (job) => job.status === STATUS_AFTER[action]);
