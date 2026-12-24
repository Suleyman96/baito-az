import { z } from "zod";
import { AGE_RANGES, isProfession, isSkill } from "@/config/professions";
import { isDistrict } from "@/config/site";
import { normalizePhone } from "@/lib/auth/validation";
import { bakuDate } from "@/lib/job-expiry";
import { cleanText, isPersonName, parseAmount, squeezeSpaces } from "@/lib/validation-rules";

// Rules for the job seeker's work profile; no database here, so it is unit-tested

export type WorkerProfileErrorKey =
  | "nameRequired"
  | "nameInvalid"
  | "phoneRequired"
  | "phoneInvalid"
  | "professionRequired"
  | "tooManyProfessions"
  | "tooManySkills"
  | "districtRequired"
  | "numberInvalid"
  | "payInvalid"
  | "workTypeRequired"
  | "dateInvalid"
  | "textTooLong";

export const MAX_EXTRA_PROFESSIONS = 5;
export const MAX_SKILLS = 15;
/** "Available from" may be at most this far ahead */
export const MAX_AVAILABLE_DAYS_AHEAD = 365;

/** Form input: single fields as strings, multi-select fields as string arrays. */
export type ProfileInput = Record<string, string | string[] | undefined>;

// Free text: invisible control characters removed, any letters and symbols kept
const text = (max: number) =>
  z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(max, "textTooLong"))
    .transform((v) => v || null);
const optionalInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) {
        ctx.addIssue({ code: "custom", message: "numberInvalid" });
        return z.NEVER;
      }
      return n;
    });
const list = (valid: (v: string) => boolean) => z.array(z.string()).transform((vs) => [...new Set(vs.filter(valid))]);
const checkbox = z.string().transform((v) => v === "on" || v === "true" || v === "1");

const schema = z.object({
  name: z
    .string()
    .transform(squeezeSpaces)
    .superRefine((v, ctx) => {
      if (!v) ctx.addIssue({ code: "custom", message: "nameRequired" });
      else if (!isPersonName(v)) ctx.addIssue({ code: "custom", message: "nameInvalid" });
    }),
  phone: z.string().transform((v, ctx) => {
    if (!v.trim()) {
      ctx.addIssue({ code: "custom", message: "phoneRequired" });
      return z.NEVER;
    }
    const phone = normalizePhone(v);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "phoneInvalid" });
      return z.NEVER;
    }
    return phone;
  }),
  ageRange: z.string().transform((v) => ((AGE_RANGES as readonly string[]).includes(v) ? v : null)),
  bio: text(500),
  primaryProfession: z.string().refine(isProfession, "professionRequired"),
  additionalProfessions: list(isProfession),
  skills: list(isSkill),
  experienceYears: optionalInt(0, 60),
  workHistory: text(2000),
  certificates: text(1000),
  district: z.string().refine(isDistrict, "districtRequired"),
  locationId: optionalInt(1, 1_000_000),
  preferredDistricts: list(isDistrict),
  maxCommuteKm: optionalInt(0, 300),
  willingToRelocate: checkbox,
  workTypes: z.array(z.enum(["FULL_TIME", "PART_TIME", "ONE_DAY"])).min(1, "workTypeRequired"),
  availableFrom: z.string().transform((v, ctx) => {
    if (!v) return null;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00+04:00`) : null;
    // A real calendar date (no 31 February), not more than a year ahead; a past date means "available now"
    if (!date || Number.isNaN(date.getTime()) || bakuDate(date) !== v || date.getTime() - Date.now() > MAX_AVAILABLE_DAYS_AHEAD * 24 * 3600e3) {
      ctx.addIssue({ code: "custom", message: "dateInvalid" });
      return z.NEVER;
    }
    return date;
  }),
  availableWeekdays: checkbox,
  availableWeekends: checkbox,
  expectedPay: z.string().transform((v, ctx) => {
    const amount = parseAmount(v);
    if (amount === undefined) {
      ctx.addIssue({ code: "custom", message: "payInvalid" });
      return z.NEVER;
    }
    return amount;
  }),
  expectedPayPeriod: z.enum(["MONTH", "DAY", "HOUR"]).catch("MONTH"),
  workplace: z.enum(["ONSITE", "REMOTE", "ANY"]).catch("ONSITE"),
  visible: checkbox,
});

export type WorkerProfileData = z.output<typeof schema>;

const SINGLE = [
  "name", "phone", "ageRange", "bio", "primaryProfession", "experienceYears", "workHistory", "certificates", "district",
  "locationId", "maxCommuteKm", "willingToRelocate", "availableFrom", "availableWeekdays", "availableWeekends",
  "expectedPay", "expectedPayPeriod", "workplace", "visible",
] as const;
/** Form value of the expected-pay select meaning the pay is agreed with the employer */
export const NEGOTIABLE = "NEGOTIABLE";

const MULTI = ["additionalProfessions", "skills", "preferredDistricts", "workTypes"] as const;

export type WeekdayValue = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
const WORKDAYS: WeekdayValue[] = ["MON", "TUE", "WED", "THU", "FRI"];
const WEEKEND: WeekdayValue[] = ["SAT", "SUN"];

/** Each day once, Monday first */
export const inWeekOrder = (days: WeekdayValue[]) => [...WORKDAYS, ...WEEKEND].filter((day) => days.includes(day));

/** The two older fields of WorkerProfile, which the directory's filter and the website's form use */
export const weekParts = (days: WeekdayValue[]) => ({
  availableWeekdays: WORKDAYS.some((day) => days.includes(day)),
  availableWeekends: WEEKEND.some((day) => days.includes(day)),
});

/**
 * WorkerProfile.availableDays for the form's two answers, until the form asks for exact days. Exact days chosen in
 * the app stay while the answer still fits them: "weekdays" is also true for someone who works only on Mondays.
 */
export function availableDays(weekdays: boolean, weekends: boolean, saved: WeekdayValue[] = []): WeekdayValue[] {
  const part = (wanted: boolean, days: WeekdayValue[]) => {
    if (!wanted) return [];
    const exact = days.filter((day) => saved.includes(day));
    return exact.length ? exact : days;
  };
  return [...part(weekdays, WORKDAYS), ...part(weekends, WEEKEND)];
}

/**
 * Validates the work profile form. Unknown codes in multi-selects are dropped rather than failing;
 * the primary profession is never also listed as an additional one.
 */
export function parseWorkerProfile(input: ProfileInput):
  | { success: true; data: WorkerProfileData }
  | { success: false; errors: Partial<Record<string, WorkerProfileErrorKey>> } {
  const one = (k: string) => {
    const v = input[k];
    return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
  };
  const many = (k: string) => {
    const v = input[k];
    return Array.isArray(v) ? v : v ? [v] : [];
  };
  const raw = Object.fromEntries([...SINGLE.map((k) => [k, one(k)]), ...MULTI.map((k) => [k, many(k)])]);
  // "Negotiable" is stored as no expected amount (shown as negotiable everywhere); the period keeps its default
  if (raw.expectedPayPeriod === NEGOTIABLE) Object.assign(raw, { expectedPay: "", expectedPayPeriod: "MONTH" });
  const parsed = schema.safeParse(raw);
  const errors: Partial<Record<string, WorkerProfileErrorKey>> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message as WorkerProfileErrorKey;
    return { success: false, errors };
  }

  const data = parsed.data;
  data.additionalProfessions = data.additionalProfessions.filter((p) => p !== data.primaryProfession);
  if (data.additionalProfessions.length > MAX_EXTRA_PROFESSIONS) errors.additionalProfessions = "tooManyProfessions";
  if (data.skills.length > MAX_SKILLS) errors.skills = "tooManySkills";
  return Object.keys(errors).length ? { success: false, errors } : { success: true, data };
}
