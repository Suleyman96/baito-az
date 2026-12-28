import { z } from "zod";
import { canReview, type Hire } from "./hires";
import { cleanText } from "./validation-rules";

// Who may review whom, and what a review must contain; no database here, so it is unit-tested

export type ReviewErrorKey = "ratingInvalid" | "commentShort" | "commentLong" | "notCompleted" | "notParticipant" | "selfReview" | "alreadyReviewed";

export const reviewSchema = z.object({
  rating: z.coerce.number({ message: "ratingInvalid" }).int("ratingInvalid").min(1, "ratingInvalid").max(5, "ratingInvalid"),
  comment: z.string().transform(cleanText).pipe(z.string().min(5, "commentShort").max(1000, "commentLong")),
});

/**
 * Why `authorId` may not review `subjectId` for this job, or null when they may. `hires`: everyone the author works or
 * worked for, or hired. Only the employer and a worker they hired review each other, once the work is over (canReview).
 */
export function reviewProblem(hires: Hire[], { jobId, authorId, subjectId }: { jobId: string; authorId: string; subjectId: string }, now: Date): ReviewErrorKey | null {
  if (authorId === subjectId) return "selfReview";
  const hire = hires.find((each) => each.jobId === jobId && otherSide(each, authorId) === subjectId);
  if (!hire || hire.gone) return "notParticipant";
  return canReview(hire, now) ? null : "notCompleted";
}

/** Whom this person deals with in a hire of theirs */
export const otherSide = ({ employerId, workerId }: Hire, userId: string) => (userId === employerId ? workerId : employerId);

/** Average rounded to one decimal (4.67 → 4.7) and the number of reviews; null average when there are none. */
export function summarizeRatings(ratings: number[]) {
  if (ratings.length === 0) return { average: null, count: 0 };
  const average = Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10;
  return { average, count: ratings.length };
}
