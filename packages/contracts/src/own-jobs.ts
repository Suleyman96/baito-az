import { z } from "zod";
import { dateSchema, dateTimeSchema, idSchema, imageSchema, pageOf, paySchema, placeSchema, slugSchema } from "./common";
import { CONTACT_METHODS, EMPLOYMENT_TYPES, JOB_STATUSES, PAY_PERIODS } from "./enums";
import type { FieldErrorKey } from "./errors";

// An employer's own jobs

export const MAX_JOB_IMAGES = 5;

const pin = "pinRequired" satisfies FieldErrorKey;
/**
 * Where on the map the work is. PLACE: somewhere in the town or village. COMPANY: at the company's own point (`position`
 * of GET /me/company). PIN: at this point. A private person's point is rounded by the server.
 */
export const jobWorkplaceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("PLACE") }),
  z.object({ kind: z.literal("COMPANY") }),
  z.object({ kind: z.literal("PIN"), latitude: z.number(pin).min(-90, pin).max(90, pin), longitude: z.number(pin).min(-180, pin).max(180, pin) }),
]);
export type JobWorkplace = z.output<typeof jobWorkplaceSchema>;

const text = (message: FieldErrorKey) => z.string(message);
const optionalText = z.string().nullish().transform((value) => value ?? "");
const optionalNumber = (message: FieldErrorKey) => z.number(message).nullish().transform((value) => value ?? null);
const uniqueIds = z.array(idSchema).transform((ids) => [...new Set(ids)]);

const jobBodyShape = {
  employmentType: z.enum(EMPLOYMENT_TYPES),
  title: text("titleRequired"),
  description: text("descriptionRequired"),
  /** One per line */
  requirements: optionalText,
  category: z.string("categoryRequired" satisfies FieldErrorKey).regex(/^[a-z0-9_-]{1,50}$/, "categoryRequired" satisfies FieldErrorKey),
  /** From GET /districts/{slug}/locations */
  locationId: z.number("locationRequired" satisfies FieldErrorKey).int("locationRequired").min(1, "locationRequired").max(1_000_000_000, "locationRequired"),
  /** Left out: as it was, or for a new job PLACE */
  workplace: jobWorkplaceSchema.nullish().transform((value) => value ?? undefined),
  contactMethod: z.enum(CONTACT_METHODS).default("PHONE"),
  /** A mobile number in Azerbaijan. Not needed for SITE_ONLY, and not saved then */
  contactPhone: optionalText,
  /** One exact amount for a one-day job, otherwise "from". Both null: by agreement */
  payMin: optionalNumber("salaryInvalid"),
  /** "Up to"; ignored for a one-day job */
  payMax: optionalNumber("salaryInvalid"),
  /** JOB, DAY or HOUR for a one-day job, otherwise MONTH, DAY or HOUR */
  payPeriod: z.enum(PAY_PERIODS),
  // One-day jobs only; ignored for the others
  /** "2026-12-26", in Azerbaijan, at most 90 days ahead */
  workDate: optionalText,
  /** "09:00", in Azerbaijan */
  startTime: optionalText,
  /** 1 to 24 */
  durationHours: optionalNumber("durationInvalid"),
  /** 1 to 100; null: 1 */
  workersNeeded: optionalNumber("workersInvalid"),
  /** New photos: completed uploads with purpose JOB_IMAGE, in the order they are shown */
  imageUploadIds: uniqueIds.default([]),
};

const checkPeriod = ({ employmentType, payPeriod }: { employmentType: string; payPeriod: string }, ctx: z.RefinementCtx) => {
  if (payPeriod === (employmentType === "ONE_DAY" ? "MONTH" : "JOB")) ctx.addIssue({ code: "custom", path: ["payPeriod"], message: "invalid" satisfies FieldErrorKey });
};

/** The server checks the values as the website's form does, and answers with the same error keys */
export const createJobBodySchema = z.object(jobBodyShape).superRefine(checkPeriod);
export type CreateJobBody = z.input<typeof createJobBodySchema>;

/** PUT /me/jobs/{id} replaces everything but the photos that stay */
export const updateJobBodySchema = z
  .object({
    ...jobBodyShape,
    /** The photos that stay, by image id; the others are deleted. Left out: all stay. They keep their order, and new ones follow them */
    imageIds: uniqueIds.optional(),
  })
  .superRefine(checkPeriod);
export type UpdateJobBody = z.input<typeof updateJobBodySchema>;

/** One-day jobs need both; the others take `{}` */
export const reactivateJobBodySchema = z.object({ workDate: optionalText, startTime: optionalText });
export type ReactivateJobBody = z.input<typeof reactivateJobBodySchema>;

/** What the employer can do with a job now */
const jobActionsSchema = z.object({
  edit: z.boolean(),
  close: z.boolean(),
  /** A closed job goes back to the admins first. Not once the work of a one-day job has started: editing gives it a new date */
  reopen: z.boolean(),
  /** Back on the site at once, for another month or until the new date */
  reactivate: z.boolean(),
  /** Final. Reviews open between the employer and the people who worked */
  complete: z.boolean(),
  /** Someone who worked there can be reviewed: GET /me/reviews */
  review: z.boolean(),
});

const ownJobShape = {
  id: idSchema,
  title: z.string(),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  category: slugSchema,
  place: placeSchema,
  pay: paySchema,
  workStart: dateTimeSchema.nullable(),
  durationHours: z.number().int().positive().nullable(),
  workersNeeded: z.number().int().positive().nullable(),
  /** The first photo */
  image: imageSchema.nullable(),
  createdAt: dateTimeSchema,
  /** ARCHIVED from the moment the listing ends. ACTIVE: listed now, so GET /jobs/{id} answers */
  status: z.enum(JOB_STATUSES),
  /** REJECTED: the admin's reason, if they gave one */
  rejectReason: z.string().nullable(),
  /** ACTIVE: the last day it is listed. A one-day job leaves the list at `workStart` */
  lastDay: dateSchema.nullable(),
  /** ARCHIVED: since when */
  archivedOn: dateSchema.nullable(),
  /** An admin approved or rejected it, and the employer has not seen that before: true only the first time it is delivered */
  newDecision: z.boolean(),
  applications: z.object({
    total: z.number().int().nonnegative(),
    /** Status NEW */
    new: z.number().int().nonnegative(),
    /** Status NEW or REVIEWED: they are told when the job is closed or completed without an answer */
    unanswered: z.number().int().nonnegative(),
  }),
  can: jobActionsSchema,
};
export const ownJobSchema = z.object(ownJobShape);
export type OwnJob = z.output<typeof ownJobSchema>;

/** Every status, newest first */
export const ownJobsPageSchema = pageOf(ownJobSchema);
export type OwnJobsPage = z.output<typeof ownJobsPageSchema>;

/** copy: `form` is for a new job. A one-day job then has no date, and a pin that was rounded becomes PLACE. Photos are not copied */
export const ownJobQuerySchema = z.object({ purpose: z.enum(["edit", "copy"]).default("edit") });

/** The values of the job form, to be sent back with POST or PUT. `district` is only for choosing the place */
export const jobFormSchema = z.object({
  employmentType: z.enum(EMPLOYMENT_TYPES),
  title: z.string(),
  description: z.string(),
  requirements: z.string().nullable(),
  category: slugSchema,
  district: slugSchema,
  locationId: z.number().int().positive(),
  workplace: jobWorkplaceSchema,
  contactMethod: z.enum(CONTACT_METHODS),
  /** null: none of its own. Offer the company's phone, or else the account's */
  contactPhone: z.string().nullable(),
  payMin: z.number().positive().nullable(),
  payMax: z.number().positive().nullable(),
  payPeriod: z.enum(PAY_PERIODS),
  workDate: dateSchema.nullable(),
  startTime: z.string().nullable(),
  durationHours: z.number().int().positive().nullable(),
  workersNeeded: z.number().int().positive().nullable(),
});
export type JobForm = z.output<typeof jobFormSchema>;

export const ownJobDetailSchema = z.object({ ...ownJobShape, images: z.array(imageSchema), form: jobFormSchema });
export type OwnJobDetail = z.output<typeof ownJobDetailSchema>;
