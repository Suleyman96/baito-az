import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { mergeHires, type Hire } from "@/lib/hires";

/** What the rules of src/lib/hires.ts need of a job */
export const hireJobSelect = { status: true, employmentType: true, completedAt: true, publishedAt: true, workStart: true, durationHours: true } as const satisfies Prisma.JobSelect;
const timesSelect = { ...hireJobSelect, company: { select: { ownerId: true, owner: { select: { deletedAt: true } } } } } as const satisfies Prisma.JobSelect;

/** Everyone this employer hired, or every job this job seeker got. Kept for the request: a page and its menu both need it */
export const readHires = cache(async (id: string, role: "SEEKER" | "EMPLOYER"): Promise<Hire[]> => {
  const seeker = role === "SEEKER";
  const [applications, offers] = await Promise.all([
    db.application.findMany({
      where: { status: { in: ["ACCEPTED", "REJECTED", "WITHDRAWN"] }, ...(seeker ? { userId: id } : { job: { company: { ownerId: id } } }) },
      select: { id: true, status: true, jobId: true, userId: true, createdAt: true, updatedAt: true, user: { select: { deletedAt: true } }, job: { select: timesSelect } },
    }),
    db.jobOffer.findMany({
      where: { status: "ACCEPTED", jobId: { not: null }, ...(seeker ? { workerId: id } : { employerId: id }) },
      orderBy: { respondedAt: "desc" },
      select: { id: true, jobId: true, workerId: true, createdAt: true, respondedAt: true, worker: { select: { deletedAt: true } }, job: { select: timesSelect } },
    }),
  ]);
  const accepted = applications.filter(({ status }) => status === "ACCEPTED");
  const others = applications.filter(({ status }) => status !== "ACCEPTED");
  return mergeHires(
    // updatedAt is the time of the answer (see notifyAnswer in src/lib/notify.ts)
    accepted.map((a) => ({ source: "application", id: a.id, jobId: a.jobId, workerId: a.userId, employerId: a.job.company.ownerId, hiredAt: a.updatedAt, gone: !!(a.user.deletedAt ?? a.job.company.owner.deletedAt), job: a.job })),
    offers.flatMap((o) =>
      o.jobId && o.job ? [{ source: "offer" as const, id: o.id, jobId: o.jobId, workerId: o.workerId, employerId: o.job.company.ownerId, hiredAt: o.respondedAt ?? o.createdAt, gone: !!(o.worker.deletedAt ?? o.job.company.owner.deletedAt), job: o.job }] : [],
    ),
    others.map((a) => ({ jobId: a.jobId, workerId: a.userId, appliedAt: a.createdAt, endedAt: a.updatedAt })),
  );
});
