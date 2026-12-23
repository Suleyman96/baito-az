import "server-only";
import type { SavedJobsPage } from "@baito/contracts";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { visible } from "@/lib/jobs";
import { getListedIds, jobCardSelect, toJobCard } from "./job-view";
import { readCursor, toPage, type PageQuery } from "./pages";
import { failForm, ok, type Result, type Viewer } from "./result";

type Person = Pick<Viewer, "id">;

/** Saves a listed job for later. Saving it again changes nothing, also when it has closed meanwhile. */
export async function saveJob(viewer: Person, jobId: string): Promise<Result<null, "jobUnavailable">> {
  const [saved, listed] = await Promise.all([
    db.savedJob.count({ where: { userId: viewer.id, jobId } }),
    db.job.count({ where: { id: jobId, ...visible(new Date()) } }),
  ]);
  if (saved) return ok(null);
  if (!listed) return failForm("NOT_FOUND", "jobUnavailable");
  try {
    // Two requests at once keep one row
    await db.savedJob.createMany({ data: { userId: viewer.id, jobId }, skipDuplicates: true });
  } catch (e) {
    // Foreign key: the job was deleted meanwhile
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") return failForm("NOT_FOUND", "jobUnavailable");
    throw e;
  }
  return ok(null);
}

/** Takes a job off the viewer's own list. Fine if it is not on it. */
export async function unsaveJob(viewer: Person, jobId: string): Promise<Result<null>> {
  await db.savedJob.deleteMany({ where: { userId: viewer.id, jobId } });
  return ok(null);
}

/**
 * What a user's saved list shows. Closed and expired jobs stay. Left out, but kept for when they are back: jobs an
 * admin has not approved since their last change (nobody has checked the new text), and jobs of blocked employers.
 * Jobs of deleted accounts are left out for good.
 */
export const inSavedList = (userId: string) =>
  ({
    userId,
    job: { status: { in: ["ACTIVE", "CLOSED", "COMPLETED", "ARCHIVED"] }, company: { owner: { blockedAt: null, deletedAt: null } } },
  }) satisfies Prisma.SavedJobWhereInput;

/** The viewer's own saved jobs, last saved first. */
export async function listSavedJobs(viewer: Person, query: PageQuery): Promise<Result<SavedJobsPage>> {
  const cursor = readCursor(query);
  if (!cursor.ok) return cursor;
  const after = cursor.data;
  const rows = await db.savedJob.findMany({
    where: { ...inSavedList(viewer.id), ...(after ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, jobId: { lt: after.id } }] } : {}) },
    orderBy: [{ createdAt: "desc" }, { jobId: "desc" }],
    take: query.limit + 1,
    select: { jobId: true, createdAt: true, job: { select: jobCardSelect } },
  });
  const listed = await getListedIds(rows.map(({ jobId }) => jobId));
  return ok(
    toPage(
      rows,
      query.limit,
      ({ createdAt, jobId }) => ({ createdAt, id: jobId }),
      ({ createdAt, jobId, job }) => ({ savedAt: createdAt.toISOString(), open: listed.has(jobId), job: toJobCard(job, true) }),
    ),
  );
}
