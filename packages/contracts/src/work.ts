import { z } from "zod";
import { companySummarySchema, dateTimeSchema, idSchema, imageSchema, paySchema, placeSchema } from "./common";
import { EMPLOYMENT_TYPES } from "./enums";
import { jobContactSchema } from "./jobs";

// The jobs a job seeker was hired for, by an accepted application or an accepted offer

export const WORK_VIEWS = ["current", "past"] as const;

export const workQuerySchema = z.object({ view: z.enum(WORK_VIEWS).default("current"), cursor: z.string().min(1).max(500).optional() });

export const workItemSchema = z.object({
  /** The application's or the offer's */
  id: idSchema,
  source: z.enum(["application", "offer"]),
  hiredAt: dateTimeSchema,
  /** open: listed now, so GET /jobs/{id} answers */
  job: z.object({ id: idSchema, title: z.string(), employmentType: z.enum(EMPLOYMENT_TYPES), open: z.boolean() }),
  /** ownerId: to write to them (/me/chats/{userId}); null when they are blocked or deleted their account */
  company: companySummarySchema.extend({ ownerId: idSchema.nullable() }),
  place: placeSchema,
  pay: paySchema,
  /** One-day jobs only, and null when the job got a new date after this person was hired */
  workStart: dateTimeSchema.nullable(),
  durationHours: z.number().int().positive().nullable(),
  /** The employer marked the job as completed. ended: the day is over, and nobody has said so yet */
  completed: z.boolean(),
  ended: z.boolean(),
  /** From an accepted application only, as in `work` of the application; an offer shares neither */
  contact: jobContactSchema.nullable(),
  address: z.string().nullable(),
  canReview: z.boolean(),
  /** When a review will be possible, if it is not yet */
  reviewsFrom: dateTimeSchema.nullable(),
});
export type WorkItem = z.output<typeof workItemSchema>;

/** An accepted offer about no job in particular. personId: null when there is no one to write to any more */
export const agreementSchema = z.object({
  id: idSchema,
  agreedAt: dateTimeSchema,
  personId: idSchema.nullable(),
  name: z.string(),
  avatar: imageSchema.nullable(),
});
export type Agreement = z.output<typeof agreementSchema>;

/** Current work is given in one page: what has a date first, the next one on top. Past work: the latest first */
export const workPageSchema = z.object({
  items: z.array(workItemSchema),
  nextCursor: z.string().nullable(),
  currentCount: z.number().int().nonnegative(),
  pastCount: z.number().int().nonnegative(),
  /** With the current work only */
  agreements: z.array(agreementSchema),
});
export type WorkPage = z.output<typeof workPageSchema>;
