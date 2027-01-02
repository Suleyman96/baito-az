import { z } from "zod";
import {
  amountInput, amountParam, dateSchema, dateTimeSchema, idSchema, imageSchema, intParam, listParam, pageOf, pageQueryShape, personNameInput,
  phoneInput, placeSchema, positionSchema, ratingSchema, searchParam, slugSchema, socialLinkSchema, textInput,
} from "./common";
import { AGE_RANGES, EMPLOYMENT_TYPES, EXPECTED_PAY_PERIODS, SOCIAL_KINDS, WEEKDAYS, WORKPLACES } from "./enums";
import type { FieldErrorKey } from "./errors";
import { receivedReviewSchema } from "./reviews";

export const MAX_EXTRA_PROFESSIONS = 5;
export const MAX_SKILLS = 15;
export const MAX_AVAILABLE_DAYS_AHEAD = 365;
export const MAX_PORTFOLIO_IMAGES = 5;

// ---- Directory

/** now: can start today. weekdays: some day from Monday to Friday. weekends: Saturday or Sunday */
export const AVAILABILITY_FILTERS = ["now", "weekdays", "weekends"] as const;
export const WORKER_SORTS = ["relevance", "rating"] as const;

const workerFilterShape = {
  /** Text in the name, a profession or a skill */
  q: searchParam,
  professionGroup: slugSchema.optional(),
  /** Used instead of professionGroup when both are given */
  profession: slugSchema.optional(),
  /** Lives there or wants to work there */
  districts: listParam(slugSchema),
  types: listParam(z.enum(EMPLOYMENT_TYPES)),
  minExperience: intParam(0, 60),
  pay: z.enum(EXPECTED_PAY_PERIODS).optional(),
  /** The most the employer can pay; people whose pay is by agreement always match */
  payMax: amountParam,
  availability: z.enum(AVAILABILITY_FILTERS).optional(),
};
const workerSort = z.enum(WORKER_SORTS).default("relevance");
/** An amount without a period is per month */
const monthlyPay = <Filters extends { pay?: (typeof EXPECTED_PAY_PERIODS)[number]; payMax?: number }>(filters: Filters): Filters =>
  filters.payMax !== undefined && !filters.pay ? { ...filters, pay: "MONTH" as const } : filters;

export const workersQuerySchema = z.object({ ...workerFilterShape, sort: workerSort, ...pageQueryShape }).transform(monthlyPay);
export type WorkersQuery = z.output<typeof workersQuerySchema>;

/** amount in AZN; null = by agreement */
export const expectedPaySchema = z.object({ amount: z.number().positive().nullable(), period: z.enum(EXPECTED_PAY_PERIODS) });

const publicProfileShape = {
  primaryProfession: slugSchema,
  additionalProfessions: z.array(slugSchema),
  skills: z.array(slugSchema),
  ageRange: z.enum(AGE_RANGES).nullable(),
  experienceYears: z.number().int().nonnegative().nullable(),
  bio: z.string().nullable(),
  place: placeSchema,
  workTypes: z.array(z.enum(EMPLOYMENT_TYPES)),
  /** null or a past day = available now */
  availableFrom: dateSchema.nullable(),
  availableDays: z.array(z.enum(WEEKDAYS)),
  expectedPay: expectedPaySchema,
};

const profileDetailShape = {
  ...publicProfileShape,
  workHistory: z.string().nullable(),
  certificates: z.string().nullable(),
  preferredDistricts: z.array(slugSchema),
  maxCommuteKm: z.number().int().nonnegative().nullable(),
  willingToRelocate: z.boolean(),
  workplace: z.enum(WORKPLACES),
  portfolio: z.array(imageSchema),
};

/** Never holds contact details. id is the user's, as in /workers/{id} */
const personShape = { id: idSchema, name: z.string(), avatar: imageSchema.nullable(), rating: ratingSchema, completedJobs: z.number().int().nonnegative() };

export const workerCardSchema = z.object({ ...personShape, ...publicProfileShape });
export type WorkerCard = z.output<typeof workerCardSchema>;

export const workersPageSchema = pageOf(workerCardSchema);
export type WorkersPage = z.output<typeof workersPageSchema>;

/** People on one map */
export const MAX_WORKER_PINS = 300;
/** The same filters as the list; with more than MAX_WORKER_PINS people its order decides who is on the map */
export const workersMapQuerySchema = z.object({ ...workerFilterShape, sort: workerSort }).transform(monthlyPay);
export type WorkersMapQuery = z.output<typeof workersMapQuerySchema>;

/** A profession at the centre of a village, town or district: never a name, and always approximate */
export const workerPinSchema = z.object({ /** As in /workers/{id} */ id: idSchema, profession: slugSchema, place: placeSchema, position: positionSchema });
export type WorkerPin = z.output<typeof workerPinSchema>;

/** truncated: more than MAX_WORKER_PINS people match; the list has the rest */
export const workersMapSchema = z.object({ items: z.array(workerPinSchema).max(MAX_WORKER_PINS), truncated: z.boolean() });
export type WorkersMap = z.output<typeof workersMapSchema>;

export const workerDetailSchema = z.object({
  ...personShape,
  memberSince: dateTimeSchema,
  /** null when the person has no work profile or hides it; the rest of the page is still shown */
  profile: z.object(profileDetailShape).nullable(),
  /** Empty when the profile is hidden */
  socialLinks: z.array(socialLinkSchema),
  /** The newest 20; rating.count is the total */
  reviews: z.array(receivedReviewSchema),
});
export type WorkerDetail = z.output<typeof workerDetailSchema>;

// ---- The job seeker's own profile

export const ownWorkerProfileSchema = z.object({
  ...profileDetailShape,
  /** Listed in the directory */
  visible: z.boolean(),
  updatedAt: dateTimeSchema,
});
export type OwnWorkerProfile = z.output<typeof ownWorkerProfileSchema>;

const number = "numberInvalid" satisfies FieldErrorKey;
const optionalInt = (min: number, max: number) => z.number(number).int(number).min(min, number).max(max, number).nullable().default(null);
const uniqueList = <Item extends z.ZodType<string, string>>(item: Item) => z.array(item).default([]).transform((values) => [...new Set(values)]);

const requiredSlug = (message: FieldErrorKey) => z.string(message).regex(/^[a-z0-9_-]{1,50}$/, message);

const date = "dateInvalid" satisfies FieldErrorKey;
const availableFromInput = z.iso
  .date(date)
  .refine((day) => Date.parse(`${day}T00:00:00+04:00`) - Date.now() <= MAX_AVAILABLE_DAYS_AHEAD * 24 * 60 * 60 * 1000, date)
  .nullable()
  .default(null);

/** A username, "@username" or a link, as typed; null = none. The server reads it (social-links.ts in apps/web) */
export const socialLinksInput = z.partialRecord(z.enum(SOCIAL_KINDS), z.string().max(200, "socialInvalid" satisfies FieldErrorKey).nullable());

/**
 * PUT /me/worker-profile replaces the whole profile: fields left out are cleared. It also saves the account's
 * name and phone, like the website's form. The server drops profession and skill codes it does not know.
 */
export const workerProfileBodySchema = z
  .object({
    name: personNameInput,
    phone: phoneInput.default(null).refine((phone) => phone !== null, "phoneRequired" satisfies FieldErrorKey),
    /** Needed when `phone` is not the account's phone, as in PATCH /me */
    currentPassword: z.string().optional(),
    socialLinks: socialLinksInput.default({}),
    ageRange: z.enum(AGE_RANGES).nullable().default(null),
    bio: textInput(500, "textTooLong"),
    primaryProfession: requiredSlug("professionRequired"),
    additionalProfessions: uniqueList(slugSchema),
    skills: uniqueList(slugSchema).pipe(z.array(z.string()).max(MAX_SKILLS, "tooManySkills" satisfies FieldErrorKey)),
    experienceYears: optionalInt(0, 60),
    workHistory: textInput(2000, "textTooLong"),
    certificates: textInput(1000, "textTooLong"),
    district: requiredSlug("districtRequired"),
    /** A town or village of `district` */
    locationId: optionalInt(1, 1_000_000_000),
    preferredDistricts: uniqueList(slugSchema),
    maxCommuteKm: optionalInt(0, 300),
    willingToRelocate: z.boolean().default(false),
    workTypes: uniqueList(z.enum(EMPLOYMENT_TYPES)).refine((types) => types.length > 0, "workTypeRequired" satisfies FieldErrorKey),
    availableFrom: availableFromInput,
    availableDays: uniqueList(z.enum(WEEKDAYS)),
    expectedPay: z.object({ amount: amountInput.nullable(), period: z.enum(EXPECTED_PAY_PERIODS) }).default({ amount: null, period: "MONTH" }),
    workplace: z.enum(WORKPLACES).default("ONSITE"),
    visible: z.boolean(),
    /** Work photos that stay, by image id; the others are deleted */
    portfolioImageIds: uniqueList(idSchema),
    /** New work photos: completed uploads with purpose PORTFOLIO */
    portfolioUploadIds: uniqueList(idSchema),
  })
  .transform((body) => ({ ...body, additionalProfessions: body.additionalProfessions.filter((p) => p !== body.primaryProfession) }))
  .superRefine((body, ctx) => {
    const add = (field: string, message: FieldErrorKey) => ctx.addIssue({ code: "custom", path: [field], message });
    if (body.additionalProfessions.length > MAX_EXTRA_PROFESSIONS) add("additionalProfessions", "tooManyProfessions");
    if (body.portfolioImageIds.length + body.portfolioUploadIds.length > MAX_PORTFOLIO_IMAGES) add("portfolioUploadIds", "imagesTooMany");
  });
export type WorkerProfileBody = z.input<typeof workerProfileBodySchema>;
