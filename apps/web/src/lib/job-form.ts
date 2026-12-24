import { CONTACT_METHODS, type ContactMethod } from "@baito/contracts";
import { z } from "zod";
import { normalizePhone } from "@/lib/auth/validation";
import { checkEndDate, oneDayExpiry, type EndDateError } from "@/lib/job-expiry";
import type { GeoSource, Point } from "@/lib/geo";
import { cleanText, isJobTitle, MAX_JOB_REQUIREMENTS, parseAmount, squeezeSpaces } from "@/lib/validation-rules";

// Error messages are dictionary keys (postJob.errors.*), translated in the form
export type JobFormErrorKey =
  | "titleRequired"
  | "descriptionRequired"
  | "categoryRequired"
  | "locationRequired"
  | "phoneInvalid"
  | "salaryInvalid"
  | "salaryRange"
  | "dateRequired"
  | "dateInPast"
  | "dateTooFar"
  | "durationInvalid"
  | "workersInvalid"
  | "requirementsLong"
  | EndDateError;

// Azerbaijan has no daylight saving time, so local time is always UTC+4
const BAKU_OFFSET = "+04:00";
const MAX_DAYS_AHEAD = 90;

// Empty form fields arrive as "" and mean "not provided"
const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalInt = (min: number, max: number, message: JobFormErrorKey) =>
  z.preprocess(blankToUndefined, z.coerce.number({ message }).int(message).min(min, message).max(max, message).optional());
/** An amount in AZN with up to 2 decimals ("3,50"); empty = not given */
const optionalAmount = z.string().optional().transform((v, ctx) => {
  const amount = parseAmount(v ?? "");
  if (amount === undefined) {
    ctx.addIssue({ code: "custom", message: "salaryInvalid" });
    return z.NEVER;
  }
  return amount ?? undefined;
});

const schema = z
  .object({
    employmentType: z.enum(["FULL_TIME", "PART_TIME", "ONE_DAY"]).catch("FULL_TIME"),
    title: z.string().transform((v) => squeezeSpaces(cleanText(v))).refine(isJobTitle, "titleRequired"),
    description: z.string().transform(cleanText).pipe(z.string().min(10, "descriptionRequired").max(3000, "descriptionRequired")),
    /** Optional, one per line */
    requirements: z.string().default("").transform(cleanText).pipe(z.string().max(MAX_JOB_REQUIREMENTS, "requirementsLong")).transform((v) => v || null),
    categoryId: z.coerce.number({ message: "categoryRequired" }).int().positive("categoryRequired"),
    locationId: z.coerce.number({ message: "locationRequired" }).int().positive("locationRequired"),
    contactMethod: z.enum(CONTACT_METHODS).catch("PHONE"),
    /** null: applications only through the site */
    contactPhone: z.string().nullable().transform((v, ctx) => {
      if (v === null) return null;
      const phone = normalizePhone(v);
      if (!phone) {
        ctx.addIssue({ code: "custom", message: "phoneInvalid" });
        return z.NEVER;
      }
      return phone;
    }),
    // Full-time / part-time: salary range per month or hour, both optional ("negotiable")
    salaryMin: optionalAmount,
    salaryMax: optionalAmount,
    // One-day jobs
    workDate: z.string().optional(),
    startTime: z.string().optional(),
    durationHours: optionalInt(1, 24, "durationInvalid"),
    workersNeeded: optionalInt(1, 100, "workersInvalid"),
    payAmount: optionalAmount,
    payPeriod: z.enum(["JOB", "DAY", "HOUR"]).catch("JOB"),
    // Full-time / part-time: the salary range can be monthly, daily or hourly
    salaryPeriod: z.enum(["MONTH", "DAY", "HOUR"]).catch("MONTH"),
  });

export type JobFormData = {
  employmentType: "FULL_TIME" | "PART_TIME" | "ONE_DAY";
  title: string;
  description: string;
  requirements: string | null;
  categoryId: number;
  locationId: number;
  contactMethod: ContactMethod;
  /** Null exactly for SITE_ONLY */
  contactPhone: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  payPeriod: "MONTH" | "DAY" | "HOUR" | "JOB";
  workStart: Date | null;
  durationHours: number | null;
  workersNeeded: number | null;
  /** One-day: the end date the employer picked (a date column, so UTC midnight), or null for the default */
  endDate: Date | null;
  /**
   * One-day: when the listing ends, from the work date and the end date. Absent for full-time / part-time:
   * their month starts at approval, so saving the form never moves it
   */
  expiresAt?: Date;
};

/** A one-day job's start from the form's date and time (Baku): in the future, at most MAX_DAYS_AHEAD days away */
export function parseWorkStart(date: string, time: string, now: Date): { workStart: Date } | { error: "dateRequired" | "dateInPast" | "dateTooFar" } {
  const workStart = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time) ? new Date(`${date}T${time}:00${BAKU_OFFSET}`) : null;
  if (!workStart || Number.isNaN(workStart.getTime())) return { error: "dateRequired" };
  if (workStart <= now) return { error: "dateInPast" };
  if (workStart.getTime() - now.getTime() > MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000) return { error: "dateTooFar" };
  return { workStart };
}

/** PIN was chosen, but there is no (valid) pin */
export type WorkplaceErrorKey = "pinRequired";

/**
 * Where on the map the work is, from the form's `workplace`: the village or town (PLACE), the company's own point
 * (COMPANY) or a pin (PIN, with `latitude` and `longitude`). Undefined when the form did not ask.
 */
export function parseWorkplace(input: Record<string, unknown>): { workplace?: { pin?: Point; workIsAtCompany?: boolean } } | { error: WorkplaceErrorKey } {
  if (input.workplace === "PLACE") return { workplace: {} };
  if (input.workplace === "COMPANY") return { workplace: { workIsAtCompany: true } };
  if (input.workplace !== "PIN") return {};
  const [latitude, longitude] = [input.latitude, input.longitude].map((v) => (typeof v === "string" && v.trim() ? Number(v) : NaN));
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { workplace: { pin: { latitude, longitude } } } : { error: "pinRequired" };
}

type Result = { success: true; data: JobFormData } | { success: false; errors: Partial<Record<string, JobFormErrorKey>> };

/** Validates the "post a job" form. Fields of the other job type are ignored. */
export function parseJobForm(input: Record<string, unknown>, now = new Date()): Result {
  const type = schema.shape.employmentType.parse(input.employmentType);
  // Hidden fields of the other job type may still hold values; drop them before validating
  const ignored = type === "ONE_DAY" ? ["salaryMin", "salaryMax", "salaryPeriod"] : ["workDate", "startTime", "durationHours", "workersNeeded", "payAmount", "payPeriod", "endDate"];
  // The same for the number of a job that takes applications only through the site: it is never saved
  const siteOnly = schema.shape.contactMethod.parse(input.contactMethod) === "SITE_ONLY";
  const contactPhone = siteOnly ? null : String(input.contactPhone ?? "");
  const parsed = schema.safeParse({ ...Object.fromEntries(Object.entries(input).filter(([k]) => !ignored.includes(k))), contactPhone });

  const errors: Partial<Record<string, JobFormErrorKey>> = {};
  const add = (field: string, key: JobFormErrorKey) => (errors[field] ??= key);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) add(String(issue.path[0]), issue.message as JobFormErrorKey);
  }

  const d = parsed.success ? parsed.data : undefined;
  let workStart: Date | null = null;
  let endDate: string | null = null;

  if (type === "ONE_DAY") {
    const start = parseWorkStart(String(input.workDate ?? ""), String(input.startTime ?? ""), now);
    if ("error" in start) add("workDate", start.error);
    else workStart = start.workStart;
    if (d && d.durationHours === undefined) add("durationHours", "durationInvalid");
    // Checked once the work date is valid: the latest end date depends on it
    if (workStart && !errors.workDate) {
      const end = checkEndDate(String(input.endDate ?? ""), workStart, now);
      if ("error" in end) add("endDate", end.error);
      else endDate = end.endDate;
    }
  } else if (d?.salaryMin && d.salaryMax && d.salaryMax < d.salaryMin) {
    add("salaryMax", "salaryRange");
  }

  if (!d || Object.keys(errors).length > 0) return { success: false, errors };

  const oneDay = type === "ONE_DAY";
  return {
    success: true,
    data: {
      employmentType: type,
      title: d.title,
      description: d.description,
      requirements: d.requirements,
      categoryId: d.categoryId,
      locationId: d.locationId,
      contactMethod: d.contactMethod,
      contactPhone: d.contactPhone,
      salaryMin: (oneDay ? d.payAmount : d.salaryMin) ?? null,
      salaryMax: oneDay ? null : (d.salaryMax ?? null),
      payPeriod: oneDay ? d.payPeriod : d.salaryPeriod,
      workStart: oneDay ? workStart : null,
      durationHours: oneDay ? (d.durationHours ?? null) : null,
      workersNeeded: oneDay ? (d.workersNeeded ?? 1) : null,
      endDate: oneDay && endDate ? new Date(`${endDate}T00:00:00Z`) : null,
      ...(oneDay && workStart ? { expiresAt: oneDayExpiry(workStart, endDate) } : {}),
    },
  };
}

type StoredJob = Omit<JobFormData, "expiresAt"> & {
  location: { district: { slug: string } };
} & Partial<{ latitude: number | null; longitude: number | null; geoSource: GeoSource | null; geoExact: boolean; company: { nameKey: string | null } }>;

/**
 * The form values of a saved job, the inverse of parseJobForm. Used to edit a job,
 * or to copy it as a new one (`copy`), which leaves a one-day job's date empty so a new one is picked.
 */
export function jobToFormValues(job: StoredJob, { copy = false } = {}): Record<string, string> {
  const str = (v: number | null | undefined) => (v == null ? "" : String(v));
  const oneDay = job.employmentType === "ONE_DAY";
  // Shown in Baku time, the same zone the form reads it in
  const [date, time] = job.workStart
    ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Baku", dateStyle: "short", timeStyle: "short" }).format(job.workStart).split(" ")
    : ["", ""];

  // A copy cannot take over a company's pin that was rounded while the employer was a private person: it would pass for exact
  const roundedPin = copy && job.geoSource === "PIN" && !job.geoExact && job.company?.nameKey !== null;
  const workplace = roundedPin ? "PLACE" : (job.geoSource ?? "PLACE");

  return {
    employmentType: job.employmentType,
    title: job.title,
    description: job.description,
    requirements: job.requirements ?? "",
    categoryId: String(job.categoryId),
    district: job.location.district.slug,
    locationId: String(job.locationId),
    workplace,
    ...(workplace === "PIN" ? { latitude: str(job.latitude), longitude: str(job.longitude) } : {}),
    contactMethod: job.contactMethod,
    // Older jobs may have no phone of their own, and SITE_ONLY has none (the form then offers the company phone)
    ...(job.contactPhone ? { contactPhone: job.contactPhone } : {}),
    ...(oneDay
      ? {
          workDate: copy ? "" : date,
          // A copy gets a new work date, so its own end date too
          endDate: copy || !job.endDate ? "" : job.endDate.toISOString().slice(0, 10),
          startTime: time,
          durationHours: str(job.durationHours),
          workersNeeded: str(job.workersNeeded),
          payAmount: str(job.salaryMin),
          payPeriod: job.payPeriod,
        }
      : { salaryMin: str(job.salaryMin), salaryMax: str(job.salaryMax), salaryPeriod: job.payPeriod }),
  };
}
