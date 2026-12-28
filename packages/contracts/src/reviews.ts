import { z } from "zod";
import { dateTimeSchema, idSchema, imageSchema, ratingSchema } from "./common";
import { ROLES } from "./enums";
import type { FieldErrorKey } from "./errors";
import { cleanText } from "./validation-rules";

export const REVIEW_COMMENT_MIN = 5;
export const REVIEW_COMMENT_MAX = 1000;

const rating = "ratingInvalid" satisfies FieldErrorKey;

export const reviewBodySchema = z.object({
  jobId: idSchema,
  /** User id of the person reviewed (`subject.id` of a pending review) */
  subjectId: idSchema,
  rating: z.number(rating).int(rating).min(1, rating).max(5, rating),
  comment: z
    .string("commentShort" satisfies FieldErrorKey)
    .transform(cleanText)
    .pipe(z.string().min(REVIEW_COMMENT_MIN, "commentShort").max(REVIEW_COMMENT_MAX, "commentLong")),
});
export type ReviewBody = z.input<typeof reviewBodySchema>;

/** id is the user's; `company` is set for employers, who are shown under its name */
export const reviewPersonSchema = z.object({
  id: idSchema,
  name: z.string(),
  role: z.enum(ROLES),
  avatar: imageSchema.nullable(),
  company: z.object({ id: idSchema, name: z.string() }).nullable(),
});

const reviewShape = { id: idSchema, rating: z.number().int().min(1).max(5), comment: z.string(), createdAt: dateTimeSchema, jobTitle: z.string() };

/** A review on someone's page */
export const receivedReviewSchema = z.object({ ...reviewShape, author: reviewPersonSchema });
export type ReceivedReview = z.output<typeof receivedReviewSchema>;

/** A review the logged-in user wrote */
export const writtenReviewSchema = z.object({ ...reviewShape, subject: reviewPersonSchema });
export type WrittenReview = z.output<typeof writtenReviewSchema>;

/** Someone from a job that is over whom the user can still review */
export const pendingReviewSchema = z.object({
  job: z.object({ id: idSchema, title: z.string(), completedAt: dateTimeSchema.nullable() }),
  subject: reviewPersonSchema,
});

/** GET /me/reviews: all three tabs at once, newest first. Not paged: one person has few reviews */
export const myReviewsSchema = z.object({
  rating: ratingSchema,
  pending: z.array(pendingReviewSchema),
  received: z.array(receivedReviewSchema),
  written: z.array(writtenReviewSchema),
});
export type MyReviews = z.output<typeof myReviewsSchema>;
