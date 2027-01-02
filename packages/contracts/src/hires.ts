import { z } from "zod";
import { dateTimeSchema, idSchema, imageSchema, paySchema, placeSchema } from "./common";
import { EMPLOYMENT_TYPES } from "./enums";
import { agreementSchema } from "./work";

// The people an employer hired, by an accepted application or an accepted offer, grouped by job

export const hireSchema = z.object({
  /** The application's or the offer's, as `source` says */
  id: idSchema,
  source: z.enum(["application", "offer"]),
  hiredAt: dateTimeSchema,
  /** hasPage false: blocked or deleted, so GET /workers/{id} does not answer and nobody can write to them */
  worker: z.object({ id: idSchema, name: z.string(), avatar: imageSchema.nullable(), hasPage: z.boolean() }),
  /** From an accepted application only, while the work is current. Later it is in the application */
  phone: z.string().nullable(),
  canReview: z.boolean(),
  /** When a review will be possible, if it is not yet */
  reviewsFrom: dateTimeSchema.nullable(),
});
export type Hire = z.output<typeof hireSchema>;

export const hiredJobSchema = z.object({
  /** For lists. A job can be there twice: once more for those who were hired for an earlier date */
  key: z.string(),
  /** open: listed now, so GET /jobs/{id} answers */
  job: z.object({ id: idSchema, title: z.string(), employmentType: z.enum(EMPLOYMENT_TYPES), open: z.boolean() }),
  place: placeSchema,
  pay: paySchema,
  /** One-day jobs only, and null for those hired for an earlier date */
  workStart: dateTimeSchema.nullable(),
  durationHours: z.number().int().positive().nullable(),
  /** completed: marked by the employer. ended: the day is over, and nobody has said so yet */
  completed: z.boolean(),
  ended: z.boolean(),
  /** POST /me/jobs/{id}/complete is possible. completeReminder: and it is time to ask for it */
  canComplete: z.boolean(),
  completeReminder: z.boolean(),
  /** Someone still waits for an answer to their application; they are told when the job is completed */
  unanswered: z.boolean(),
  hires: z.array(hireSchema),
});
export type HiredJob = z.output<typeof hiredJobSchema>;

/** Current work is given in one page: what has a date first, the next one on top. Past work: the latest first. The counts are of people */
export const hiresPageSchema = z.object({
  items: z.array(hiredJobSchema),
  nextCursor: z.string().nullable(),
  currentCount: z.number().int().nonnegative(),
  pastCount: z.number().int().nonnegative(),
  /** With the current work only: accepted offers about no job in particular */
  agreements: z.array(agreementSchema),
});
export type HiresPage = z.output<typeof hiresPageSchema>;
