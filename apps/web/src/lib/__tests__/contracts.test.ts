import * as contract from "@baito/contracts";
import { describe, expect, it } from "vitest";
import * as professions from "@/config/professions";
import * as databaseEnums from "@/generated/prisma/enums";
import { locales } from "@/i18n/config";
import { EMPLOYER_STATUSES, type ApplyErrorKey } from "@/lib/applications";
import type { AuthErrorKey } from "@/lib/auth/validation";
import * as images from "@/lib/images";
import type { JobFormErrorKey, WorkplaceErrorKey } from "@/lib/job-form";
import { OFFER_MESSAGE_MAX, OFFER_MESSAGE_MIN, OFFER_REPLY_MAX, type OfferErrorKey } from "@/lib/job-offers";
import * as resumes from "@/lib/resumes";
import type { ReviewErrorKey } from "@/lib/reviews";
import type { CodeError } from "@/server/services/phone-codes";
import { SOCIAL_KINDS } from "@/lib/social-links";
import { MESSAGE_MAX } from "@/lib/messages";
import { MAX_WORKER_PINS } from "@/lib/map/workers";
import * as profile from "@/lib/worker-profile";

const shared: Record<string, readonly string[]> = {
  Role: contract.ROLES,
  EmploymentType: contract.EMPLOYMENT_TYPES,
  ContactMethod: contract.CONTACT_METHODS,
  PayPeriod: contract.PAY_PERIODS,
  JobStatus: contract.JOB_STATUSES,
  ApplicationStatus: contract.APPLICATION_STATUSES,
  OfferStatus: contract.OFFER_STATUSES,
  Workplace: contract.WORKPLACES,
  Weekday: contract.WEEKDAYS,
  SessionKind: contract.SESSION_KINDS,
  DevicePlatform: contract.DEVICE_PLATFORMS,
  NotificationType: contract.NOTIFICATION_TYPES,
  UploadPurpose: contract.UPLOAD_PURPOSES,
  UploadStatus: contract.UPLOAD_STATUSES,
  ReportTarget: contract.REPORT_TARGETS,
  ReportReason: contract.REPORT_REASONS,
};
/** Never sent by the API */
const internal = ["EmailStatus", "GeoSource", "ReportStatus"];

const inDatabase: Record<string, Record<string, string> | undefined> = databaseEnums;
const sorted = (values: readonly string[]) => [...values].sort();

describe("contract enums", () => {
  it.each(Object.keys(shared))("%s matches the database", (name) => expect(sorted(shared[name])).toEqual(sorted(Object.values(inDatabase[name] ?? {}))));

  it("cover every database enum that is not internal", () => {
    const known = [...Object.keys(shared), ...internal];
    expect(Object.keys(inDatabase).filter((name) => !known.includes(name))).toEqual([]);
  });
});

describe("contract limits and lists", () => {
  it("match the website's", () => {
    expect(contract.LOCALES).toEqual(locales);
    expect(contract.AGE_RANGES).toEqual(professions.AGE_RANGES);
    expect(contract.SOCIAL_KINDS).toEqual(SOCIAL_KINDS);
    expect(contract.MAX_EXTRA_PROFESSIONS).toBe(profile.MAX_EXTRA_PROFESSIONS);
    expect(contract.MAX_SKILLS).toBe(profile.MAX_SKILLS);
    expect(contract.MAX_AVAILABLE_DAYS_AHEAD).toBe(profile.MAX_AVAILABLE_DAYS_AHEAD);
    expect(contract.MAX_PORTFOLIO_IMAGES).toBe(images.MAX_JOB_IMAGES);
    expect(contract.MAX_JOB_IMAGES).toBe(images.MAX_JOB_IMAGES);
    expect(contract.ANSWER_STATUSES).toEqual(EMPLOYER_STATUSES);
    expect(contract.MAX_WORKER_PINS).toBe(MAX_WORKER_PINS);
    expect(contract.MAX_IMAGE_BYTES).toBe(images.MAX_IMAGE_BYTES);
    expect(contract.IMAGE_MIME_TYPES).toEqual(images.ALLOWED_IMAGE_TYPES);
    expect(contract.MAX_RESUME_BYTES).toBe(resumes.MAX_RESUME_BYTES);
    expect(contract.RESUME_MIME_TYPES).toEqual(Object.values(resumes.RESUME_TYPES));
    expect([contract.MIN_OFFER_MESSAGE, contract.MAX_OFFER_MESSAGE]).toEqual([OFFER_MESSAGE_MIN, OFFER_MESSAGE_MAX]);
    expect(contract.MAX_OFFER_REPLY).toBe(OFFER_REPLY_MAX);
    expect(contract.MAX_CHAT_MESSAGE).toBe(MESSAGE_MAX);
  });
});

// Checked by `npm run typecheck`: a key added on one side only does not compile
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Keys<List extends readonly string[]> = List[number];

const sameErrorKeys: [
  Same<Keys<typeof contract.AUTH_ERROR_KEYS>, AuthErrorKey>,
  Same<Keys<typeof contract.JOB_FORM_ERROR_KEYS>, JobFormErrorKey | WorkplaceErrorKey | "tooManyJobs">,
  Same<Keys<typeof contract.WORKER_PROFILE_ERROR_KEYS>, profile.WorkerProfileErrorKey>,
  Same<Keys<typeof contract.IMAGE_ERROR_KEYS>, images.ImageErrorKey | "imageRequired">,
  Same<Keys<typeof contract.RESUME_ERROR_KEYS>, resumes.ResumeErrorKey | "noFile">,
  Same<Keys<typeof contract.APPLY_ERROR_KEYS>, ApplyErrorKey>,
  Same<Keys<typeof contract.REVIEW_ERROR_KEYS>, ReviewErrorKey>,
  Same<Keys<typeof contract.OFFER_ERROR_KEYS>, OfferErrorKey>,
  Same<Keys<typeof contract.PHONE_CODE_ERROR_KEYS>, CodeError>,
] = [true, true, true, true, true, true, true, true, true];

it("error keys are the same on both sides", () => expect(sameErrorKeys.every(Boolean)).toBe(true));
