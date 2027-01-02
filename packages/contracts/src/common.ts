import { z } from "zod";
import { EMPLOYMENT_TYPES, JOB_STATUSES, LOCALES, PAY_PERIODS, SOCIAL_KINDS } from "./enums";
import type { FieldErrorKey } from "./errors";
import { cleanText, EMAIL, isCompanyName, isPersonName, MAX_AMOUNT, MAX_EMAIL_LENGTH, normalizePhone, normalizeWhatsApp, parseAmount, passwordProblem, squeezeSpaces } from "./validation-rules";

export const idSchema = z.string().min(1).max(64);
/** Category, district, profession or skill code, e.g. "zaqatala" or "cook_assistant" */
export const slugSchema = z.string().regex(/^[a-z0-9_-]{1,50}$/);
/** A moment in UTC: "2026-12-26T05:00:00.000Z" */
export const dateTimeSchema = z.iso.datetime();
/** A calendar day in Azerbaijan: "2026-12-26" */
export const dateSchema = z.iso.date();
export const localizedTextSchema = z.record(z.enum(LOCALES), z.string());

// ---- Pagination

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 50;

/** `cursor` is the previous answer's nextCursor, sent back unchanged. Its content is not part of the contract */
export const pageQueryShape = {
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
  cursor: z.string().min(1).max(500).optional(),
};
export const pageQuerySchema = z.object(pageQueryShape);

/** nextCursor is null on the last page */
export const pageOf = <Item extends z.ZodType>(item: Item) => z.object({ items: z.array(item), nextCursor: z.string().nullable() });

// ---- Values in query strings

const blankToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

/** Several values separated by commas: "zaqatala,qax". Repeated values count once; none = no filter */
export const listParam = <Item extends z.ZodType<string, string>>(item: Item) =>
  z
    .string()
    .transform((value) => [...new Set(value.split(",").map((v) => v.trim()).filter(Boolean))])
    .pipe(z.array(item).max(100))
    .transform((values) => (values.length ? values : undefined))
    .optional();

export const intParam = (min: number, max: number) => z.preprocess(blankToUndefined, z.coerce.number().int().min(min).max(max).optional());

/** An amount as the website's filters accept it: "500", "3.5" or "3,50" */
export const amountParam = z
  .string()
  .transform((value, ctx) => {
    const amount = parseAmount(value);
    if (amount === undefined) ctx.addIssue({ code: "custom", message: "payInvalid" satisfies FieldErrorKey });
    return amount ?? undefined;
  })
  .optional();

export const searchParam = z
  .string()
  .trim()
  .max(100, "textTooLong" satisfies FieldErrorKey)
  .transform((value) => value || undefined)
  .optional();

// ---- Values in request bodies

/** Free text: control characters removed, "" and null = not given */
export const textInput = (max: number, tooLong: FieldErrorKey) =>
  z
    .string()
    .nullish()
    .transform((value) => cleanText(value ?? ""))
    .pipe(z.string().max(max, tooLong))
    .transform((value) => value || null);

export const personNameInput = z
  .string("nameRequired" satisfies FieldErrorKey)
  .transform(squeezeSpaces)
  .superRefine((value, ctx) => {
    if (!value) ctx.addIssue({ code: "custom", message: "nameRequired" satisfies FieldErrorKey });
    else if (!isPersonName(value)) ctx.addIssue({ code: "custom", message: "nameInvalid" satisfies FieldErrorKey });
  });

/** "" and null: a private person */
export const companyNameInput = z
  .string()
  .nullable()
  .transform((value, ctx) => {
    const name = squeezeSpaces(value ?? "");
    if (name.length > 100) ctx.addIssue({ code: "custom", message: "companyNameLong" satisfies FieldErrorKey });
    else if (name && !isCompanyName(name)) ctx.addIssue({ code: "custom", message: "companyNameInvalid" satisfies FieldErrorKey });
    return name || null;
  });

/** An email address, trimmed and lowercased; "" and null = none */
export const emailInput = z
  .string()
  .nullable()
  .transform((value) => value?.trim() || null)
  .pipe(z.email({ pattern: EMAIL, error: "emailInvalid" satisfies FieldErrorKey }).max(MAX_EMAIL_LENGTH, "emailInvalid").toLowerCase().nullable());

/** A mobile number in any usual way of writing it, returned as "+994501234567"; "" and null = none */
export const phoneInput = z
  .string()
  .nullable()
  .transform((value, ctx) => {
    if (!value?.trim()) return null;
    const phone = normalizePhone(value);
    if (!phone) ctx.addIssue({ code: "custom", message: "phoneInvalid" satisfies FieldErrorKey });
    return phone;
  });

/** The number of a WhatsApp in any country, with "+" and the country code unless it is Azerbaijani; "" and null = none */
export const whatsappInput = z
  .string()
  .nullable()
  .transform((value, ctx) => {
    if (!value?.trim()) return null;
    const number = normalizeWhatsApp(value);
    if (!number) ctx.addIssue({ code: "custom", message: "whatsappInvalid" satisfies FieldErrorKey });
    return number;
  });

export const newPasswordInput = z.string("passwordShort" satisfies FieldErrorKey).superRefine((value, ctx) => {
  const problem = passwordProblem(value);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});

/** An amount in AZN: more than 0, at most MAX_AMOUNT, up to 2 decimals */
export const amountInput = z.number("payInvalid" satisfies FieldErrorKey).refine((n) => n > 0 && n <= MAX_AMOUNT && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "payInvalid" satisfies FieldErrorKey);

// ---- Shared parts of responses

export const imageSchema = z.object({ id: idSchema, url: z.url() });
export type ApiImage = z.output<typeof imageSchema>;

/** approximate: show "≈" and no exact pin (a private person's address, or only the village is known) */
export const positionSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  approximate: z.boolean(),
});
export type Position = z.output<typeof positionSchema>;

/** A district and, when known, a town or village in it. `name` is official Azerbaijani, the same in every language */
export const placeSchema = z.object({ district: slugSchema, locationId: z.number().int().positive().nullable(), name: z.string().nullable() });

/**
 * Pay in AZN for one `period`. Both amounts null = by agreement. One-day jobs have one exact amount, in
 * `min`; for other jobs only `min` means "from" and only `max` means "up to".
 */
export const paySchema = z.object({ min: z.number().positive().nullable(), max: z.number().positive().nullable(), period: z.enum(PAY_PERIODS) });

/** average: one decimal, null when there are no reviews yet */
export const ratingSchema = z.object({ average: z.number().min(1).max(5).nullable(), count: z.number().int().nonnegative() });

/** A public link to a social network or messenger, ready to open */
export const socialLinkSchema = z.object({ kind: z.enum(SOCIAL_KINDS), url: z.url(), label: z.string() });

/** isPrivatePerson: hires under their own name, so show no company badge */
export const companySummarySchema = z.object({ id: idSchema, name: z.string(), logo: imageSchema.nullable(), isPrivatePerson: z.boolean() });

/**
 * A job as other lists mention it (applications, offers, reviews). Unlike a job card it can be about a job
 * that is no longer listed. open: listed now, so GET /jobs/{id} answers; otherwise show it as closed.
 */
export const jobSummarySchema = z.object({
  id: idSchema,
  title: z.string(),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  status: z.enum(JOB_STATUSES),
  open: z.boolean(),
  company: companySummarySchema,
});
export type JobSummary = z.output<typeof jobSummarySchema>;
