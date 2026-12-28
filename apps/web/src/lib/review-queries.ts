import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { readHires } from "@/lib/hire-queries";
import { canReview, sortHires } from "@/lib/hires";
import { otherSide } from "@/lib/reviews";

const person = { select: { id: true, name: true, avatarId: true, role: true, company: { select: { id: true, name: true } } } } as const;

/** Average stars (one decimal) and number of reviews a user has received. */
export async function getRatingSummary(userId: string) {
  const { _avg, _count } = await db.review.aggregate({ where: { subjectId: userId }, _avg: { rating: true }, _count: true });
  return { average: _avg.rating === null ? null : Math.round(_avg.rating * 10) / 10, count: _count };
}

/** Reviews a user has received, newest first, with who wrote them and for which job. */
export function getReviewsAbout(userId: string) {
  return db.review.findMany({
    where: { subjectId: userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, rating: true, comment: true, createdAt: true, author: person, job: { select: { title: true } } },
  });
}

/** Reviews this user has written. */
export function getReviewsBy(userId: string) {
  return db.review.findMany({
    where: { authorId: userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, rating: true, comment: true, createdAt: true, subject: person, job: { select: { title: true } } },
  });
}

type Person = { id: string; role: "SEEKER" | "EMPLOYER" | "ADMIN" };

/** Admins neither hire nor work */
export const hiresOf = async ({ id, role }: Person) => (role === "ADMIN" ? [] : readHires(id, role));

/** The hires this person can still review, the latest work first, without those already reviewed. Kept for the request. */
const hiresToReview = cache(async (id: string, role: Person["role"]) => {
  const now = new Date();
  const open = sortHires((await hiresOf({ id, role })).filter((hire) => canReview(hire, now)), true);
  if (open.length === 0) return [];
  const written = await db.review.findMany({ where: { authorId: id }, select: { jobId: true, subjectId: true } });
  const done = new Set(written.map(({ jobId, subjectId }) => `${jobId}:${subjectId}`));
  return open.filter((hire) => !done.has(`${hire.jobId}:${otherSide(hire, id)}`));
});

/** Reviews this user can still write: one entry per job and person. */
export async function getPendingReviews({ id, role }: Person) {
  const hires = await hiresToReview(id, role);
  const [jobs, people] = await Promise.all([
    db.job.findMany({ where: { id: { in: hires.map(({ jobId }) => jobId) } }, select: { id: true, title: true, completedAt: true } }),
    db.user.findMany({ where: { id: { in: hires.map((hire) => otherSide(hire, id)) } }, ...person }),
  ]);
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const personById = new Map(people.map((p) => [p.id, p]));
  return hires.flatMap((hire) => {
    const [job, subject] = [jobById.get(hire.jobId), personById.get(otherSide(hire, id))];
    return job && subject ? [{ job, subject }] : [];
  });
}

/** How many reviews this user can still write (menu badge). */
export const countPendingReviews = async ({ id, role }: Person) => (await hiresToReview(id, role)).length;

/** The jobs for which this user still has a review to write. */
export const getJobIdsToReview = async ({ id, role }: Person) => new Set((await hiresToReview(id, role)).map(({ jobId }) => jobId));

/** A job seeker's public profile: no contacts, no CV. Null for other roles and blocked users. */
export function getWorkerProfile(id: string) {
  return db.user.findFirst({
    where: { id, role: "SEEKER", blockedAt: null, deletedAt: null },
    select: { id: true, name: true, avatarId: true, createdAt: true },
  });
}

/** Rating summaries for several users at once (e.g. the companies list), keyed by user id. */
export async function getRatingSummaries(userIds: string[]) {
  const rows = await db.review.groupBy({ by: ["subjectId"], where: { subjectId: { in: userIds } }, _avg: { rating: true }, _count: true });
  return new Map(rows.map((r) => [r.subjectId, { average: r._avg.rating === null ? null : Math.round(r._avg.rating * 10) / 10, count: r._count }]));
}
