import "server-only";
import type { MyReviews, WrittenReview } from "@baito/contracts";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getJobForReview, getPendingReviews, getRatingSummary } from "@/lib/review-queries";
import { reviewProblem, type ReviewErrorKey } from "@/lib/reviews";
import { personSelect, receivedReviewSelect, toPerson, toReceivedReview, toWrittenReview, writtenReviewSelect } from "./person-view";
import { failForm, ok, type Result, type Viewer } from "./result";

type Person = Pick<Viewer, "id">;

/** People see each other's reviews with their names; the page of a person has only the newest */
export const REVIEWS_SHOWN = 20;
const NEWEST_FIRST = [{ createdAt: "desc" }, { id: "desc" }] as const satisfies Prisma.ReviewOrderByWithRelationInput[];

/** Whether the viewer may review this person for this job: only the two sides of a completed job may. */
export async function checkReview(viewer: Person, jobId: string, subjectId: string): Promise<Result<null, ReviewErrorKey>> {
  const job = await getJobForReview(jobId);
  const problem = job ? reviewProblem(job, viewer.id, subjectId) : "notParticipant";
  if (!problem) return ok(null);
  return failForm(problem === "notCompleted" ? "CONFLICT" : "FORBIDDEN", problem);
}

/** Saves a review (already checked for length and stars). One per job and person, never changed later. */
export async function createReview(viewer: Person, review: { jobId: string; subjectId: string; rating: number; comment: string }): Promise<Result<WrittenReview, ReviewErrorKey>> {
  const { jobId, subjectId, rating, comment } = review;
  const allowed = await checkReview(viewer, jobId, subjectId);
  if (!allowed.ok) return allowed;
  try {
    const row = await db.review.create({ data: { jobId, authorId: viewer.id, subjectId, rating, comment }, select: writtenReviewSelect });
    return ok(toWrittenReview(row));
  } catch (e) {
    // The unique index: this person was already reviewed for this job (double submit or a second tab)
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return failForm("CONFLICT", "alreadyReviewed");
    throw e;
  }
}

/** The newest reviews about someone, for their public page. */
export async function getNewestReviewsAbout(userId: string) {
  const rows = await db.review.findMany({ where: { subjectId: userId }, orderBy: NEWEST_FIRST, take: REVIEWS_SHOWN, select: receivedReviewSelect });
  return rows.map(toReceivedReview);
}

/** The viewer's reviews: received, written and still to write. */
export async function getMyReviews(viewer: Person): Promise<MyReviews> {
  const [rating, pending, received, written] = await Promise.all([
    getRatingSummary(viewer.id),
    getPendingReviews(viewer.id),
    db.review.findMany({ where: { subjectId: viewer.id }, orderBy: NEWEST_FIRST, select: receivedReviewSelect }),
    db.review.findMany({ where: { authorId: viewer.id }, orderBy: NEWEST_FIRST, select: writtenReviewSelect }),
  ]);
  const people = await db.user.findMany({ where: { id: { in: pending.map(({ subject }) => subject.id) } }, select: personSelect });
  const byId = new Map(people.map((person) => [person.id, toPerson(person)]));
  return {
    rating,
    pending: pending.flatMap(({ job, subject }) => {
      const person = byId.get(subject.id);
      return person ? [{ job: { ...job, completedAt: job.completedAt?.toISOString() ?? null }, subject: person }] : [];
    }),
    received: received.map(toReceivedReview),
    written: written.map(toWrittenReview),
  };
}
