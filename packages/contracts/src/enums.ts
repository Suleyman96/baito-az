// Fixed lists of the API. Those that exist in the database have the same names and values as in
// apps/web/prisma/schema.prisma; a test in apps/web compares them.

export const ROLES = ["SEEKER", "EMPLOYER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "ONE_DAY"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

/** What an amount is for. JOB = the whole one-day job */
export const PAY_PERIODS = ["MONTH", "DAY", "HOUR", "JOB"] as const;
export type PayPeriod = (typeof PAY_PERIODS)[number];

/** Periods a job seeker can name for the pay they expect */
export const EXPECTED_PAY_PERIODS = ["MONTH", "DAY", "HOUR"] as const satisfies readonly PayPeriod[];

export const JOB_STATUSES = ["PENDING", "ACTIVE", "CLOSED", "REJECTED", "COMPLETED", "ARCHIVED"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/** How to reach an employer besides applying, which always works. SITE_ONLY: not at all */
export const CONTACT_METHODS = ["PHONE", "WHATSAPP", "SITE_ONLY"] as const;
export type ContactMethod = (typeof CONTACT_METHODS)[number];

/** WITHDRAWN is set by the job seeker, the others by the employer */
export const APPLICATION_STATUSES = ["NEW", "REVIEWED", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** CANCELLED: accepted first, then called off by either side */
export const OFFER_STATUSES = ["PENDING", "ACCEPTED", "DECLINED", "CANCELLED"] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const WORKPLACES = ["ONSITE", "REMOTE", "ANY"] as const;
export type Workplace = (typeof WORKPLACES)[number];

export const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const SESSION_KINDS = ["WEB", "MOBILE"] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

export const DEVICE_PLATFORMS = ["IOS", "ANDROID"] as const;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

export const NOTIFICATION_TYPES = ["NEW_APPLICATION", "APPLICATION_STATUS", "APPLICATION_WITHDRAWN", "NEW_OFFER", "OFFER_REPLY", "JOB_ARCHIVED", "JOB_APPROVED", "JOB_REJECTED", "JOB_CLOSED", "OFFER_CANCELLED", "NEW_JOB"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const UPLOAD_PURPOSES = ["AVATAR", "JOB_IMAGE", "PORTFOLIO", "RESUME"] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

export const UPLOAD_STATUSES = ["PENDING", "READY"] as const;
export type UploadStatus = (typeof UPLOAD_STATUSES)[number];

export const REPORT_TARGETS = ["JOB", "USER", "REVIEW", "OFFER"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_REASONS = ["SPAM", "SCAM", "MISLEADING", "OFFENSIVE", "OTHER"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

// Not database enums

export const LOCALES = ["az", "en", "ja", "ru"] as const;
export type Locale = (typeof LOCALES)[number];

export const AGE_RANGES = ["18-24", "25-34", "35-44", "45-54", "55+"] as const;
export type AgeRange = (typeof AGE_RANGES)[number];

export const SOCIAL_KINDS = ["instagram", "facebook", "tiktok", "whatsapp", "telegram"] as const;
export type SocialKind = (typeof SOCIAL_KINDS)[number];
