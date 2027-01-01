import { z } from "zod";
import { dateTimeSchema, idSchema, imageSchema, jobSummarySchema, pageOf, textInput } from "./common";
import { OFFER_STATUSES } from "./enums";
import type { FieldErrorKey } from "./errors";

export const MAX_OFFER_REPLY = 1000;

/** An offer the job seeker received */
export const offerSchema = z.object({
  id: idSchema,
  message: z.string(),
  status: z.enum(OFFER_STATUSES),
  /** The job seeker's own answer */
  reply: z.string().nullable(),
  respondedAt: dateTimeSchema.nullable(),
  /** true the first time this offer is delivered */
  isNew: z.boolean(),
  /** id is the user's, for reports */
  employer: z.object({ id: idSchema, name: z.string(), avatar: imageSchema.nullable(), company: z.object({ id: idSchema, name: z.string() }).nullable() }),
  /** null when the offer names no job, or that job was deleted */
  job: jobSummarySchema.nullable(),
  /** Accepted, and the work has not started: either side can still call it off */
  canCancel: z.boolean(),
  createdAt: dateTimeSchema,
});
export type Offer = z.output<typeof offerSchema>;

/** Newest first */
export const offersPageSchema = pageOf(offerSchema);
export type OffersPage = z.output<typeof offersPageSchema>;

export const offerReplyBodySchema = z.object({
  decision: z.enum(["ACCEPTED", "DECLINED"], "decisionRequired" satisfies FieldErrorKey),
  reply: textInput(MAX_OFFER_REPLY, "replyLong"),
});
export type OfferReplyBody = z.input<typeof offerReplyBodySchema>;
