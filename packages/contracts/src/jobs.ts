import { z } from "zod";
import {
  amountParam, companySummarySchema, dateSchema, dateTimeSchema, idSchema, imageSchema, intParam, listParam, pageOf, pageQueryShape,
  paySchema, placeSchema, positionSchema, searchParam, slugSchema,
} from "./common";
import { APPLICATION_STATUSES, EMPLOYMENT_TYPES, PAY_PERIODS, type PayPeriod } from "./enums";
import type { FieldErrorKey } from "./errors";

/**
 * recent: newest first. distance: nearest first, jobs without a position last (needs X-Position).
 * workStart: one-day jobs that have not started, soonest first.
 */
export const JOB_SORTS = ["recent", "distance", "workStart"] as const;
export const MAX_RADIUS_KM = 100;
/** Pins in one map answer */
export const MAX_MAP_PINS = 300;

const jobFilterShape = {
  /** Text in the title, description or company name */
  q: searchParam,
  types: listParam(z.enum(EMPLOYMENT_TYPES)),
  categories: listParam(slugSchema),
  districts: listParam(slugSchema),
  /** One town or village (from /districts/{slug}/locations) */
  locationId: intParam(1, 1_000_000_000),
  companyId: idSchema.optional(),
  pay: z.enum(PAY_PERIODS).optional(),
  payMin: amountParam,
  payMax: amountParam,
};

/** As on the website: a reversed pay range is put right, and amounts without a period are per month */
function normalizePay<Filters extends { pay?: PayPeriod; payMin?: number; payMax?: number }>(filters: Filters): Filters {
  const { payMin, payMax } = filters;
  const reversed = payMin !== undefined && payMax !== undefined && payMin > payMax;
  const amountGiven = payMin !== undefined || payMax !== undefined;
  return {
    ...filters,
    ...(reversed ? { payMin: payMax, payMax: payMin } : {}),
    ...(amountGiven && !filters.pay ? { pay: "MONTH" as const } : {}),
  };
}

export const jobsQuerySchema = z
  .object({
    ...jobFilterShape,
    /** Only jobs with a position within this distance of X-Position */
    radiusKm: intParam(1, MAX_RADIUS_KM),
    sort: z.enum(JOB_SORTS).default("recent"),
    ...pageQueryShape,
  })
  .transform(normalizePay);
export type JobsQuery = z.output<typeof jobsQuerySchema>;

const bound = (limit: number) => {
  const key = "boundsInvalid" satisfies FieldErrorKey;
  return z.string(key).trim().min(1, key).transform(Number).pipe(z.number(key).min(-limit, key).max(limit, key));
};

/** The visible map rectangle in degrees, with the same filters as the list */
export const jobsMapQuerySchema = z
  .object({ north: bound(90), south: bound(90), east: bound(180), west: bound(180), ...jobFilterShape })
  .superRefine(({ north, south, east, west }, ctx) => {
    if (south >= north) ctx.addIssue({ code: "custom", path: ["south"], message: "boundsInvalid" satisfies FieldErrorKey });
    if (west >= east) ctx.addIssue({ code: "custom", path: ["west"], message: "boundsInvalid" satisfies FieldErrorKey });
  })
  .transform(normalizePay);
export type JobsMapQuery = z.output<typeof jobsMapQuerySchema>;

/** One-day jobs have workStart, durationHours and workersNeeded; the others have null there */
export const jobCardSchema = z.object({
  id: idSchema,
  title: z.string(),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  category: slugSchema,
  company: companySummarySchema,
  place: placeSchema,
  position: positionSchema.nullable(),
  /** Straight line from X-Position; null without that header or when the job has no position */
  distanceMeters: z.number().int().nonnegative().nullable(),
  pay: paySchema,
  workStart: dateTimeSchema.nullable(),
  durationHours: z.number().int().positive().nullable(),
  workersNeeded: z.number().int().positive().nullable(),
  /** The first photo */
  image: imageSchema.nullable(),
  createdAt: dateTimeSchema,
  /** The last day the job is listed. A one-day job leaves the list at `workStart` */
  lastDay: dateSchema,
  /** Always false without a login */
  saved: z.boolean(),
});
export type JobCard = z.output<typeof jobCardSchema>;

export const jobsPageSchema = pageOf(jobCardSchema);
export type JobsPage = z.output<typeof jobsPageSchema>;

/** The part of a job card that a pin and its small card show, so a job card with a position is a pin too */
export const jobPinSchema = z.object({
  id: idSchema,
  title: z.string(),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  category: slugSchema,
  company: companySummarySchema,
  place: placeSchema,
  position: positionSchema,
  pay: paySchema,
});
export type JobPin = z.output<typeof jobPinSchema>;

/** truncated: more than MAX_MAP_PINS jobs are here; ask the user to zoom in */
export const jobsMapSchema = z.object({ items: z.array(jobPinSchema).max(MAX_MAP_PINS), truncated: z.boolean() });
export type JobsMap = z.output<typeof jobsMapSchema>;

/**
 * How to reach the employer about a job, as they chose. SITE_ONLY has no number: only applying is left. A job whose
 * employer has no number at all is SITE_ONLY too.
 */
export const jobContactSchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("PHONE"), phone: z.string() }),
  z.object({ method: z.literal("WHATSAPP"), phone: z.string(), /** Opens the chat */ url: z.url() }),
  z.object({ method: z.literal("SITE_ONLY"), phone: z.null() }),
]);
export type JobContact = z.output<typeof jobContactSchema>;

export const jobDetailSchema = jobCardSchema.extend({
  description: z.string(),
  /** One per line, at most MAX_JOB_REQUIREMENTS characters */
  requirements: z.string().nullable(),
  images: z.array(imageSchema),
  contact: jobContactSchema,
  /** The company's written address. A private person's only for themselves, admins and the job seeker they accepted for this job */
  address: z.string().nullable(),
  /** Applying needs a CV (full-time jobs) */
  resumeRequired: z.boolean(),
  /** The logged-in job seeker's own application. WITHDRAWN: they can apply again */
  myApplication: z.object({ id: idSchema, status: z.enum(APPLICATION_STATUSES), createdAt: dateTimeSchema }).nullable(),
});
export type JobDetail = z.output<typeof jobDetailSchema>;
