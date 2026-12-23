import "server-only";
import type { ApplicationStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { Viewer } from "./result";

export type JobFlags = {
  saved: boolean;
  /** The viewer's own application, in the form of the contract's JobDetail.myApplication; null = not applied */
  application: { id: string; status: ApplicationStatus; createdAt: string } | null;
};

/**
 * What the viewer did with these jobs. The map has an entry for every id given. Only the viewer's own rows are
 * read; without a login everything is false, with no query.
 */
export async function getJobFlags(viewer: Pick<Viewer, "id"> | null, jobIds: string[]): Promise<Map<string, JobFlags>> {
  const mine = { userId: viewer?.id, jobId: { in: jobIds } };
  const [saved, applications] =
    viewer && jobIds.length
      ? await Promise.all([
          db.savedJob.findMany({ where: mine, select: { jobId: true } }),
          db.application.findMany({ where: mine, select: { jobId: true, id: true, status: true, createdAt: true } }),
        ])
      : [[], []];

  const savedIds = new Set(saved.map(({ jobId }) => jobId));
  const applied = new Map(applications.map(({ jobId, id, status, createdAt }) => [jobId, { id, status, createdAt: createdAt.toISOString() }]));
  return new Map(jobIds.map((id) => [id, { saved: savedIds.has(id), application: applied.get(id) ?? null }]));
}
