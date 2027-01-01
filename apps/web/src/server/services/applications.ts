import "server-only";
import type { Application, ApplicationsPage } from "@baito/contracts";
import { Prisma } from "@/generated/prisma/client";
import { hireJobSelect } from "@/lib/hire-queries";
import { canHire, isSettled } from "@/lib/hires";
import { applyProblem, canWithdraw, type ApplyErrorKey, type EmployerStatus } from "@/lib/applications";
import { db } from "@/lib/db";
import { visible } from "@/lib/jobs";
import { notificationKey } from "@/lib/notification-key";
import { acceptedWorkSelect, workForApplicant } from "./accepted-work";
import { addressForApplicant } from "./company-address";
import { unavailableReason } from "./job-search";
import { getListedIds, jobSummarySelect, toJobSummary } from "./job-view";
import { readCursor, toPage, type PageQuery } from "./pages";
import { checkLimits, giveBack } from "./rate-limit";
import { fail, failForm, ok, type Result, type Viewer } from "./result";

/** The part of the viewer that these rules need, so the website's CurrentUser fits too */
type Person = Pick<Viewer, "id" | "role">;

/**
 * A job seeker applies to a listed job with their current CV and an optional message (already checked).
 * created: false when they had applied before (a double click or a retried request); nothing new is made then.
 * An application they withdrew is used again, as if it were new.
 * When it is true, the caller runs notifyNewApplication after its answer.
 */
export async function applyToJob(viewer: Person, jobId: string, message: string | null): Promise<Result<{ id: string; created: boolean }, ApplyErrorKey>> {
  if (viewer.role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");

  // Only jobs that are publicly listed right now accept applications
  const now = new Date();
  const job = await db.job.findFirst({ where: { id: jobId, ...visible(now) }, select: { employmentType: true } });
  if (!job) return failForm("NOT_FOUND", await unavailableReason(jobId, now));
  const { resumeId } = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { resumeId: true } });
  const problem = applyProblem(job, !!resumeId);
  if (problem) return failForm("VALIDATION", problem);

  const earlier = await db.application.findUnique({ where: { jobId_userId: { jobId, userId: viewer.id } }, select: { id: true, status: true } });
  if (earlier?.status === "WITHDRAWN") return applyAgain(viewer, earlier.id, { message, resumeId });
  if (earlier) return ok({ id: earlier.id, created: false });

  const limited = await checkLimits([["applicationDay", viewer.id]], "tooManyRequests");
  if (limited) return limited;

  try {
    const { id } = await db.application.create({ data: { jobId, userId: viewer.id, message, resumeId }, select: { id: true } });
    return ok({ id, created: true });
  } catch (e) {
    // Unique per job and person, which also decides between two requests at once
    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    await giveBack("applicationDay", viewer.id);
    const { id } = await db.application.findUniqueOrThrow({ where: { jobId_userId: { jobId, userId: viewer.id } }, select: { id: true } });
    return ok({ id, created: false });
  }
}

/** Two requests at once: the second finds the application no longer withdrawn and changes nothing. */
async function applyAgain(viewer: Person, id: string, data: { message: string | null; resumeId: string | null }): Promise<Result<{ id: string; created: boolean }, "tooManyRequests">> {
  const limited = await checkLimits([["applyAgain", id], ["applicationDay", viewer.id]], "tooManyRequests");
  if (limited) return limited;
  const created = await db.$transaction(async (tx) => {
    const { count } = await tx.application.updateMany({ where: { id, status: "WITHDRAWN" }, data: { ...data, status: "NEW", createdAt: new Date() } });
    // They were about the withdrawn one, and each event is only notified once per application
    if (count > 0) await tx.notification.deleteMany({ where: { applicationId: id } });
    return count > 0;
  });
  if (!created) await giveBack("applicationDay", viewer.id);
  return ok({ id, created });
}

const applicationSelect = {
  id: true, status: true, message: true, createdAt: true, updatedAt: true,
  resume: { select: { id: true, fileName: true } },
  job: {
    select: {
      ...jobSummarySelect,
      ...acceptedWorkSelect,
      // More of the company than the summary needs, for the rules about its address and phone
      company: { select: { ...jobSummarySelect.company.select, phone: true, address: true, owner: { select: { ...jobSummarySelect.company.select.owner.select, id: true, blockedAt: true } } } },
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
  work: workForApplicant(row),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

async function findOwnApplication(viewer: Person, where: { jobId: string } | { id: string }): Promise<Application | null> {
  const row = await db.application.findFirst({ where: { ...where, userId: viewer.id }, select: applicationSelect });
  return row && toApplication(row, await getListedIds([row.job.id]));
}

/**
 * applyToJob for the app, which may repeat a request whose answer was lost: an application that exists is the
 * answer, even if the job closed or the CV was removed since. Not one that was withdrawn: that is applying again.
 */
export async function applyOnce(viewer: Person, jobId: string, message: string | null): Promise<Result<{ application: Application; created: boolean }, ApplyErrorKey>> {
  const earlier = await findOwnApplication(viewer, { jobId });
  if (earlier && earlier.status !== "WITHDRAWN") return ok({ application: earlier, created: false });

  const result = await applyToJob(viewer, jobId, message);
  if (!result.ok) return result;
  const application = await findOwnApplication(viewer, { jobId });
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

/**
 * The job seeker takes back their application (rules: canWithdraw). The employer loses what was sent with it: the CV is
 * detached here, message and contacts are left out where employers read applications. A private person's address
 * goes with the status "accepted".
 * changed: false when it was withdrawn before. When it is true, the caller runs notifyWithdrawal and
 * deleteQueuedFiles after its answer.
 */
export async function withdrawApplication(viewer: Person, applicationId: string): Promise<Result<{ application: Application; changed: boolean }, "seekersOnly" | "notWithdrawable">> {
  if (viewer.role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");

  const outcome = await db.$transaction(async (tx) => {
    // Locked, so an answer of the employer or the completion of the job happens wholly before this or wholly after
    await tx.$queryRaw`
      SELECT 1 FROM "Application" a JOIN "Job" j ON j."id" = a."jobId"
      WHERE a."id" = ${applicationId} AND a."userId" = ${viewer.id}
      FOR UPDATE OF a FOR SHARE OF j`;
    const row = await tx.application.findFirst({ where: { id: applicationId, userId: viewer.id }, select: { status: true, resumeId: true, updatedAt: true, job: { select: hireJobSelect } } });
    if (!row) return "missing";
    if (row.status === "WITHDRAWN") return "unchanged";
    if (!canWithdraw({ status: row.status, answeredAt: row.updatedAt, job: row.job }, new Date())) return "refused";

    await tx.application.update({ where: { id: applicationId }, data: { status: "WITHDRAWN", resumeId: null, answerEmailedAt: null } });
    // Replaced since it was sent, and kept only for this employer
    if (row.resumeId) await tx.resume.deleteMany({ where: { id: row.resumeId, currentOf: null, applications: { none: {} } } });
    // The message about the withdrawal takes its place
    await tx.notification.updateMany({ where: { applicationId, type: "NEW_APPLICATION", readAt: null }, data: { readAt: new Date() } });
    // The answer to it does not count any more
    await tx.notification.deleteMany({ where: { applicationId, type: "APPLICATION_STATUS" } });
    return "withdrawn";
  });

  if (outcome === "refused") return failForm("CONFLICT", "notWithdrawable");
  const application = outcome === "missing" ? null : await findOwnApplication(viewer, { id: applicationId });
  return application ? ok({ application, changed: outcome === "withdrawn" }) : fail("NOT_FOUND");
}

/**
 * The employer of the job sets an application's status. Someone else's application looks like one that does not exist.
 * The job seeker gets a notification about a changed answer; after its answer the caller runs
 * notifyAnswer(applicationId, status).
 */
export async function setApplicationStatus(viewer: Person, applicationId: string, status: EmployerStatus): Promise<Result<null>> {
  if (viewer.role !== "EMPLOYER") return fail("FORBIDDEN");
  const own = { id: applicationId, job: { company: { ownerId: viewer.id } } };
  return db.$transaction(async (tx) => {
    // Locked as in withdrawApplication, so the completion of the job happens wholly before this or wholly after
    await tx.$queryRaw`
      SELECT 1 FROM "Application" a JOIN "Job" j ON j."id" = a."jobId"
      WHERE a."id" = ${applicationId} FOR UPDATE OF a FOR SHARE OF j`;
    const row = await tx.application.findFirst({ where: own, select: { status: true, updatedAt: true, job: { select: hireJobSelect } } });
    if (!row) return fail("NOT_FOUND");
    if (row.status === status) return ok(null);
    // A withdrawn application has no answer any more. Un-hiring someone after the work would take away their review of
    // the employer, and hiring someone who never worked there would let the employer review them
    const now = new Date();
    const refused = row.status === "WITHDRAWN" || (status === "ACCEPTED" ? !canHire(row.job, now) : row.status === "ACCEPTED" && isSettled({ hiredAt: row.updatedAt, job: row.job }, now));
    if (refused) return fail("NOT_FOUND");
    const seen = await tx.notification.count({ where: { applicationId, type: "APPLICATION_STATUS", readAt: { not: null } } });
    await tx.application.update({
      where: { id: applicationId },
      // They saw the answer before this one, so this one may be emailed again
      data: { status, ...(seen > 0 ? { answerEmailedAt: null } : {}) },
    });

    // Only the newest answer counts, and "new" is none
    await tx.notification.deleteMany({ where: { applicationId, type: "APPLICATION_STATUS" } });
    const { userId, user } = await tx.application.findUniqueOrThrow({ where: { id: applicationId }, select: { userId: true, user: { select: { deletedAt: true } } } });
    if (status !== "NEW" && !user.deletedAt) {
      await tx.notification.create({ data: { type: "APPLICATION_STATUS", sendKey: notificationKey.applicationStatus(applicationId, status), applicationId, userId } });
    }
    return ok(null);
  });
}
