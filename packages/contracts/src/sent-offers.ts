import { z } from "zod";
import { cleanText } from "./validation-rules";
import { dateTimeSchema, idSchema, imageSchema, jobSummarySchema, pageOf } from "./common";
import { OFFER_STATUSES } from "./enums";
import type { FieldErrorKey } from "./errors";

// Offers an employer sends to job seekers

export const MIN_OFFER_MESSAGE = 10;
export const MAX_OFFER_MESSAGE = 1000;

/** jobId: one of the employer's listed jobs (`jobs` of GET /workers/{id}/offers); null: about no job in particular */
export const sendOfferBodySchema = z.object({
  message: z
    .string("messageShort" satisfies FieldErrorKey)
    .transform(cleanText)
    .pipe(z.string().min(MIN_OFFER_MESSAGE, "messageShort" satisfies FieldErrorKey).max(MAX_OFFER_MESSAGE, "messageLong" satisfies FieldErrorKey)),
  jobId: idSchema.nullable().default(null),
});
export type SendOfferBody = z.input<typeof sendOfferBodySchema>;

export const sentOfferSchema = z.object({
  id: idSchema,
  message: z.string(),
  status: z.enum(OFFER_STATUSES),
  /** The job seeker's answer */
  reply: z.string().nullable(),
  respondedAt: dateTimeSchema.nullable(),
  /** The job seeker answered, or cancelled, and the employer has not seen that before: true only the first time GET /me/sent-offers delivers it */
  isNew: z.boolean(),
  /** hasPage false: blocked or deleted, so GET /workers/{id} does not answer */
  worker: z.object({ id: idSchema, name: z.string(), avatar: imageSchema.nullable(), hasPage: z.boolean() }),
  /** null when the offer names no job, or that job was deleted */
  job: jobSummarySchema.nullable(),
  /** Accepted, and the work has not started: either side can still call it off */
  canCancel: z.boolean(),
  createdAt: dateTimeSchema,
});
export type SentOffer = z.output<typeof sentOfferSchema>;

/** Newest first */
export const sentOffersPageSchema = pageOf(sentOfferSchema);
export type SentOffersPage = z.output<typeof sentOffersPageSchema>;

/** What the form for an offer to one job seeker needs. An offer that waits for an answer cannot be sent a second time */
export const workerOffersSchema = z.object({
  /** false: the person hides their profile, so offers are refused with notAvailable */
  available: z.boolean(),
  /** The employer's listed jobs. waiting: an offer about it was sent and has no answer yet */
  jobs: z.array(z.object({ id: idSchema, title: z.string(), waiting: z.boolean() })),
  /** The same for an offer about no job in particular */
  generalWaiting: z.boolean(),
  /** Everything sent to this person, newest first. Marks nothing as seen */
  offers: z.array(sentOfferSchema),
});
export type WorkerOffers = z.output<typeof workerOffersSchema>;
