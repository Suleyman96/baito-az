import {
  cleanText,
  createJobBodySchema,
  isJobTitle,
  MAX_JOB_REQUIREMENTS,
  normalizePhone,
  parseAmount,
  squeezeSpaces,
  toFieldErrors,
  type BodyOf,
  type FieldErrorKey,
  type JobForm,
  type JobWorkplace,
  type MyCompany,
  type PayPeriod,
} from "@baito/contracts";
import { z } from "zod";

import type { OwnJobDetail } from "@/api/responses";
import type { Day } from "@/jobs/calendar";
import type { Point } from "@/map/areas";
import { toNumber, toText, type WorkPhoto } from "@/me/work-profile-form";

export const oneDayPeriods = ["JOB", "DAY", "HOUR"] as const satisfies PayPeriod[];
export const monthlyPeriods = ["MONTH", "DAY", "HOUR"] as const satisfies PayPeriod[];

/** The form's fields. Numbers are texts here, as they are typed. Both kinds of pay are kept while the type changes */
export type JobFormValues = {
  employmentType: JobForm["employmentType"];
  title: string;
  category: string | null;
  workDate: Day | null;
  startTime: string;
  duration: string;
  workers: string;
  amount: string;
  amountPeriod: (typeof oneDayPeriods)[number];
  payMin: string;
  payMax: string;
  salaryPeriod: (typeof monthlyPeriods)[number];
  district: string | null;
  place: { id: number; name: string } | null;
  workplace: JobWorkplace["kind"];
  pin: Point | null;
  description: string;
  requirements: string;
  photos: WorkPhoto[];
  contactMethod: JobForm["contactMethod"];
  contactPhone: string;
};

/** One-day jobs first: they are what most people come for */
const emptyValues: JobFormValues = {
  employmentType: "ONE_DAY",
  title: "",
  category: null,
  workDate: null,
  startTime: "",
  duration: "",
  workers: "1",
  amount: "",
  amountPeriod: "JOB",
  payMin: "",
  payMax: "",
  salaryPeriod: "MONTH",
  district: null,
  place: null,
  workplace: "PLACE",
  pin: null,
  description: "",
  requirements: "",
  photos: [],
  contactMethod: "PHONE",
  contactPhone: "",
};

type FormStart = {
  /** The job that is changed or copied; null for a new one */
  job: OwnJobDetail | null;
  copy: boolean;
  company: MyCompany;
  accountPhone: string | null;
  decimalSeparator: string;
};

export function toJobFormValues({ job, copy, company, accountPhone, decimalSeparator }: FormStart): JobFormValues {
  const ownPhone = company.phone ?? accountPhone ?? "";
  if (!job) return { ...emptyValues, contactPhone: ownPhone };
  const { form } = job;
  const { workplace } = form;
  const oneDay = form.employmentType === "ONE_DAY";
  return {
    ...emptyValues,
    employmentType: form.employmentType,
    title: form.title,
    category: form.category,
    workDate: form.workDate,
    startTime: form.startTime ?? "",
    duration: toText(form.durationHours),
    workers: toText(form.workersNeeded) || "1",
    ...(oneDay
      ? { amount: toText(form.payMin, decimalSeparator), amountPeriod: oneDayPeriods.find((period) => period === form.payPeriod) ?? "JOB" }
      : {
          payMin: toText(form.payMin, decimalSeparator),
          payMax: toText(form.payMax, decimalSeparator),
          salaryPeriod: monthlyPeriods.find((period) => period === form.payPeriod) ?? "MONTH",
        }),
    district: form.district,
    place: { id: form.locationId, name: job.place.name ?? "" },
    // The company may have taken its point off the map since
    workplace: workplace.kind === "COMPANY" && !company.position ? "PLACE" : workplace.kind,
    pin: workplace.kind === "PIN" ? { latitude: workplace.latitude, longitude: workplace.longitude } : null,
    description: form.description,
    requirements: form.requirements ?? "",
    photos: copy ? [] : job.images.map(({ id, url }) => ({ kind: "kept", id, uri: url })),
    contactMethod: form.contactMethod,
    contactPhone: form.contactPhone ?? ownPhone,
  };
}

/** NaN for what is not an amount: the contract's rules refuse it at the right field */
const toAmount = (text: string) => {
  const amount = parseAmount(text);
  return amount === undefined ? NaN : amount;
};

function toWorkplace({ workplace, pin }: JobFormValues): JobWorkplace {
  return workplace === "PIN" ? { kind: "PIN", latitude: pin?.latitude ?? NaN, longitude: pin?.longitude ?? NaN } : { kind: workplace };
}

/** Of the fields that belong to the other type of work, nothing is sent */
export function toJobBody(values: JobFormValues): BodyOf<"updateJob"> {
  const oneDay = values.employmentType === "ONE_DAY";
  const photoIds = (kind: WorkPhoto["kind"]) => values.photos.filter((photo) => photo.kind === kind).map(({ id }) => id);
  return {
    employmentType: values.employmentType,
    title: values.title,
    description: values.description,
    requirements: values.requirements,
    // Empty ones are refused as missing
    category: values.category ?? "",
    locationId: values.place?.id ?? 0,
    workplace: toWorkplace(values),
    contactMethod: values.contactMethod,
    contactPhone: values.contactMethod === "SITE_ONLY" ? "" : values.contactPhone,
    payMin: toAmount(oneDay ? values.amount : values.payMin),
    payMax: oneDay ? null : toAmount(values.payMax),
    payPeriod: oneDay ? values.amountPeriod : values.salaryPeriod,
    workDate: oneDay ? values.workDate : null,
    startTime: oneDay ? values.startTime : null,
    durationHours: oneDay ? toNumber(values.duration) : null,
    workersNeeded: oneDay ? toNumber(values.workers) : null,
    imageUploadIds: photoIds("new"),
    imageIds: photoIds("kept"),
  };
}

/** How far ahead a one-day job can be */
export const mostDaysAhead = 90;
const dayMs = 24 * 60 * 60 * 1000;

/** The moment of a day and time in Azerbaijan, or null while one of them is missing or wrong */
export function toWorkStart(day: Day | null | undefined, time: string | null | undefined): string | null {
  return day && time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? new Date(`${day}T${time}:00+04:00`).toISOString() : null;
}

type Problems = Record<string, FieldErrorKey>;

/** When the work starts: in the future, and not too far away */
export function checkWorkStart(day: Day | null | undefined, time: string | null | undefined): Problems {
  if (!day) return { workDate: "dateRequired", ...(time ? {} : { startTime: "dateRequired" }) };
  const start = toWorkStart(day, time);
  if (!start) return { startTime: "dateRequired" };
  const wait = Date.parse(start) - Date.now();
  return wait <= 0 ? { workDate: "dateInPast" } : wait > mostDaysAhead * dayMs ? { workDate: "dateTooFar" } : {};
}

const isBetween = (value: number, least: number, most: number) => Number.isInteger(value) && value >= least && value <= most;

/** The server's own rules, which the contract only describes, so that every mistake is shown at once and without waiting */
function checkJob(body: BodyOf<"updateJob">): Problems {
  const problems: Problems = {};
  const description = cleanText(body.description);
  if (!isJobTitle(cleanText(body.title))) problems.title = "titleRequired";
  if (description.length < 10 || description.length > 3000) problems.description = "descriptionRequired";
  if (cleanText(body.requirements ?? "").length > MAX_JOB_REQUIREMENTS) problems.requirements = "requirementsLong";
  if (body.contactMethod !== "SITE_ONLY" && !normalizePhone(body.contactPhone ?? "")) problems.contactPhone = "phoneInvalid";
  if (body.employmentType !== "ONE_DAY") {
    return body.payMin && body.payMax && body.payMax < body.payMin ? { ...problems, payMax: "salaryRange" } : problems;
  }
  if (!isBetween(body.durationHours ?? NaN, 1, 24)) problems.durationHours = "durationInvalid";
  if (!isBetween(body.workersNeeded ?? 1, 1, 100)) problems.workersNeeded = "workersInvalid";
  return { ...problems, ...checkWorkStart(body.workDate, body.startTime) };
}

export const jobRules = z.custom<BodyOf<"updateJob">>().superRefine((body, ctx) => {
  const checked = createJobBodySchema.safeParse(body);
  const problems = { ...checkJob(body), ...(checked.success ? {} : toFieldErrors(checked.error)) };
  for (const [field, message] of Object.entries(problems)) ctx.addIssue({ code: "custom", path: [field], message });
});

/** What an admin reads, in the form in which the server keeps it */
const reviewedParts = (job: Pick<BodyOf<"updateJob">, "employmentType" | "title" | "description" | "requirements" | "category" | "contactMethod" | "contactPhone">) =>
  JSON.stringify([
    job.employmentType,
    squeezeSpaces(cleanText(job.title)),
    cleanText(job.description),
    cleanText(job.requirements ?? ""),
    job.category,
    job.contactMethod,
    job.contactMethod === "SITE_ONLY" ? null : normalizePhone(job.contactPhone ?? ""),
  ]);

/** A changed text, category, contact or type, or a new photo, goes to the admins first. The server decides; this is for the warning */
export const needsReview = (before: JobForm, body: BodyOf<"updateJob">) =>
  reviewedParts(before) !== reviewedParts(body) || (body.imageUploadIds ?? []).length > 0;

/** Writes the colon by itself, because a keyboard with numbers only has none: "9" → "09", "0930" → "09:30" */
export function typeTime(text: string): string {
  const digits = text.replace(/\D/g, "");
  const time = (/^[3-9]/.test(digits) ? `0${digits}` : digits).slice(0, 4);
  return time.length > 2 ? `${time.slice(0, 2)}:${time.slice(2)}` : time;
}
