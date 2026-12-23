import "server-only";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { cardInclude, PAGE_SIZE } from "@/lib/jobs";
import { getListedIds } from "@/server/services/job-view";
import { inSavedList } from "@/server/services/saved-jobs";

/**
 * One page of a user's own saved jobs, last saved first; `job` fits JobCard and JobList. open: false = show it as
 * closed and without a link, because its page is gone. For a heart on other lists, use getJobFlags.
 */
export async function getSavedJobs(userId: string, page = 1) {
  // Whether a job is still listed depends on the current time, so this runs per request
  await connection();
  const where = inSavedList(userId);
  const [rows, total] = await Promise.all([
    db.savedJob.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { jobId: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { createdAt: true, job: { include: cardInclude } },
    }),
    db.savedJob.count({ where }),
  ]);
  const listed = await getListedIds(rows.map(({ job }) => job.id));
  return {
    items: rows.map(({ createdAt, job }) => ({ savedAt: createdAt, open: listed.has(job.id), job })),
    total,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}
