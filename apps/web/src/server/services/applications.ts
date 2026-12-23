import "server-only";
import type { Application, ApplicationsPage } from "@baito/contracts";
import { Prisma } from "@/generated/prisma/client";
import { applyProblem, type ApplicationStatusValue, type ApplyErrorKey } from "@/lib/applications";
import { db } from "@/lib/db";
import { visible } from "@/lib/jobs";
import { addressForApplicant } from "./company-address";
import { getListedIds, jobSummarySelect, toJobSummary } from "./job-view";
import { readCursor, toPage, type PageQuery } from "./pages";
import { fail, failForm, ok, type Result, type Viewer } from "./result";

/** The part of the viewer that these rules need, so the website's CurrentUser fits too */
type Person = Pick<Viewer, "id" | "role">;

/**
 * A job seeker applies to a listed job with their current CV and an optional message (already checked).
 * created: false when they had applied before (a double click or a retried request); nothing new is made then.
 * When it is true, the caller runs notifyNewApplication after its answer.
 */
export async function applyToJob(viewer: Person, jobId: string, message: string | null): Promise<Result<{ id: string; created: boolean }, ApplyErrorKey>> {
  if (viewer.role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");

  // Only jobs that are publicly listed right now accept applications
  const job = await db.job.findFirst({ where: { id: jobId, ...visible(new Date()) }, select: { employmentType: true } });
  if (!job) return failForm("NOT_FOUND", "jobUnavailable");
  const { resumeId } = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { resumeId: true } });
  const problem = applyProblem(job, !!resumeId);
  if (problem) return failForm("VALIDATION", problem);

  try {
    const { id } = await db.application.create({ data: { jobId, userId: viewer.id, message, resumeId }, select: { id: true } });
    return ok({ id, created: true });
  } catch (e) {
    // Unique per job and person, which also decides between two requests at once
    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    const { id } = await db.application.findUniqueOrThrow({ where: { jobId_userId: { jobId, userId: viewer.id } }, select: { id: true } });
    return ok({ id, created: false });
  }
}

const applicationSelect = {
  id: true, status: true, message: true, createdAt: true, updatedAt: true,
  resume: { select: { id: true, fileName: true } },
  job: {
    select: {
      ...jobSummarySelect,
      // More of the company than the summary needs, for the rule about its address
      company: { select: { ...jobSummarySelect.company.select, address: true, owner: { select: { ...jobSummarySelect.company.select.owner.select, blockedAt: true } } } },
    },
  },
} as const satisfies Prisma.ApplicationSelect;
type ApplicationRow = Prisma.ApplicationGetPayload<{ select: typeof applicationSelect }>;

const toApplication = (row: ApplicationRow, listed: Set<string>): Application => ({
  id: row.id,
  status: row.status,
  message: row.message,
  resume: row.resume,
  job: toJobSummary(row.job, listed.has(row.job.id)),
  address: addressForApplicant(row),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

async function findOwnApplication(viewer: Person, jobId: string): Promise<Application | null> {
  const row = await db.application.findUnique({ where: { jobId_userId: { jobId, userId: viewer.id } }, select: applicationSelect });
  return row && toApplication(row, await getListedIds([jobId]));
}

/**
 * applyToJob for the app, which may repeat a request whose answer was lost: an application that exists is the
 * answer, even if the job closed or the CV was removed since.
 */
export async function applyOnce(viewer: Person, jobId: string, message: string | null): Promise<Result<{ application: Application; created: boolean }, ApplyErrorKey>> {
  const earlier = await findOwnApplication(viewer, jobId);
  if (earlier) return ok({ application: earlier, created: false });

  const result = await applyToJob(viewer, jobId, message);
  if (!result.ok) return result;
  const application = await findOwnApplication(viewer, jobId);
  // null: the job was deleted in this moment, and the application with it
  return application ? ok({ application, created: result.data.created }) : failForm("NOT_FOUND", "jobUnavailable");
}

/** The job seeker's own applications, newest first. */
export async function listOwnApplications(viewer: Person, query: PageQuery): Promise<Result<ApplicationsPage>> {
  if (viewer.role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");
  const cursor = readCursor(query);
  if (!cursor.ok) return cursor;
  const after = cursor.data;
  const rows = await db.application.findMany({
    where: { userId: viewer.id, ...(after ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: query.limit + 1,
    select: applicationSelect,
  });
  const listed = await getListedIds(rows.map(({ job }) => job.id));
  return ok(toPage(rows, query.limit, (row) => row, (row) => toApplication(row, listed)));
}

/** The employer of the job sets an application's status. Someone else's application looks like one that does not exist. */
export async function setApplicationStatus(viewer: Person, applicationId: string, status: ApplicationStatusValue): Promise<Result<null>> {
  if (viewer.role !== "EMPLOYER") return fail("FORBIDDEN");
  // Once the job is completed, a hired worker stays hired: un-hiring them would take away their review of the employer
  const { count } = await db.application.updateMany({
    where: { id: applicationId, job: { company: { ownerId: viewer.id } }, NOT: { status: "ACCEPTED", job: { status: "COMPLETED" } } },
    data: { status },
  });
  return count > 0 ? ok(null) : fail("NOT_FOUND");
}
