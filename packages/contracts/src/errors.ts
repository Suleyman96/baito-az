import { z } from "zod";

/** Every error code with its HTTP status */
export const ERROR_STATUS = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TOO_LARGE: 413,
  VALIDATION: 422,
  UPDATE_REQUIRED: 426,
  RATE_LIMITED: 429,
  INTERNAL: 500,
} as const;
export type ErrorCode = keyof typeof ERROR_STATUS;
export const ERROR_CODES = Object.keys(ERROR_STATUS) as [ErrorCode, ...ErrorCode[]];

// Field error keys. All but API_ERROR_KEYS are the website's own keys, translated in its dictionaries under
// the names given here; a test in apps/web checks that both sides list the same ones.

/** auth.errors */
export const AUTH_ERROR_KEYS = [
  "nameRequired", "nameInvalid", "emailInvalid", "phoneInvalid", "whatsappInvalid", "contactRequired", "passwordShort", "passwordWeak", "passwordLong",
  "emailTaken", "phoneTaken", "invalidCredentials", "blocked", "tooManyAttempts", "tooManyRequests", "currentPasswordRequired", "currentPasswordWrong", "companyNameLong",
  "companyNameInvalid", "descriptionLong", "addressLong", "locationInvalid", "socialInvalid", "companyNameTaken", "confirmRequired",
  "deleteNotAllowed", "termsRequired",
] as const;

/** postJob.errors */
export const JOB_FORM_ERROR_KEYS = [
  "titleRequired", "descriptionRequired", "categoryRequired", "locationRequired", "phoneInvalid", "salaryInvalid", "salaryRange",
  "dateRequired", "dateInPast", "dateTooFar", "durationInvalid", "workersInvalid", "requirementsLong", "pinRequired",
  "tooManyJobs",
] as const;

/** workerProfile.errors */
export const WORKER_PROFILE_ERROR_KEYS = [
  "nameRequired", "nameInvalid", "phoneRequired", "phoneInvalid", "professionRequired", "tooManyProfessions", "tooManySkills",
  "districtRequired", "numberInvalid", "payInvalid", "workTypeRequired", "dateInvalid", "textTooLong",
] as const;

export const IMAGE_ERROR_KEYS = ["imageType", "imageTooLarge", "imagesTooMany", "imageRequired"] as const;

/** resume.errors */
export const RESUME_ERROR_KEYS = ["resumeType", "resumeTooLarge", "resumeRequired", "noFile"] as const;

/** apply.errors */
export const APPLY_ERROR_KEYS = ["resumeType", "resumeTooLarge", "resumeRequired", "messageLong", "jobUnavailable", "jobStarted", "seekersOnly", "tooManyRequests"] as const;

/** reviews.errors */
export const REVIEW_ERROR_KEYS = [
  "ratingInvalid", "commentShort", "commentLong", "notCompleted", "notParticipant", "selfReview", "alreadyReviewed",
] as const;

/** offers.errors */
export const OFFER_ERROR_KEYS = [
  "messageShort", "messageLong", "replyLong", "decisionRequired", "loginRequired", "employersOnly", "ownProfile", "notAvailable",
  "jobInvalid", "alreadySent", "tooMany", "offerClosed", "failed",
] as const;

/** phoneCode.errors */
export const PHONE_CODE_ERROR_KEYS = ["codeWrong", "useEmail", "notConfirmed", "tooManyRequests"] as const;

/** New with the API, not in the website's dictionaries */
export const API_ERROR_KEYS = [
  /** Missing, or not of the expected type: a mistake in the app rather than in what the user typed */
  "invalid",
  /** Sorting or limiting by distance without the X-Position header */
  "positionRequired",
  /** A map rectangle with its sides swapped or outside the world */
  "boundsInvalid",
  /** The upload does not exist, expired, is not completed, or was made for something else */
  "uploadInvalid",
  /** The employer rejected the application, or the job is completed: it cannot be withdrawn any more */
  "notWithdrawable",
  /** An admin logged in to the app. Admins have the website only */
  "adminsUseWebsite",
  /** Not six digits */
  "codeInvalid",
  "messageRequired",
  /** More than MAX_CHAT_MESSAGE characters */
  "chatMessageLong",
  /** Nobody can write in this conversation: one of the two is blocked or deleted, or there is no accepted application or offer */
  "chatClosed",
  "tooManyAlerts",
  /** The job is in another state by now, so this cannot be done with it: load it again */
  "jobChanged",
  /** The application was withdrawn, the work is over, or someone who was accepted has begun to work: load it again */
  "answerClosed",
] as const;

export const FIELD_ERROR_KEYS = [
  ...new Set([
    ...AUTH_ERROR_KEYS, ...JOB_FORM_ERROR_KEYS, ...WORKER_PROFILE_ERROR_KEYS, ...IMAGE_ERROR_KEYS, ...RESUME_ERROR_KEYS,
    ...APPLY_ERROR_KEYS, ...REVIEW_ERROR_KEYS, ...OFFER_ERROR_KEYS, ...PHONE_CODE_ERROR_KEYS, ...API_ERROR_KEYS,
  ]),
];
export type FieldErrorKey = (typeof FIELD_ERROR_KEYS)[number];

/** The key in `fields` for a problem that belongs to no single field, as in the website's forms */
export const FORM_FIELD = "form";

/**
 * The body of every error response. An app older than the server may meet codes and keys it does not
 * know: they are read as INTERNAL and "invalid" instead of failing.
 */
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES).catch("INTERNAL"),
    fields: z.record(z.string(), z.enum(FIELD_ERROR_KEYS).catch("invalid")).optional(),
    /** Also in the server's log; show it with unexpected errors so support can find them */
    requestId: z.string(),
  }),
});
export type ErrorResponse = z.output<typeof errorResponseSchema>;

const isFieldErrorKey = (message: string): message is FieldErrorKey => (FIELD_ERROR_KEYS as readonly string[]).includes(message);

/** The first problem of each field, for `fields`. Zod's own English messages become "invalid". */
export function toFieldErrors(error: z.ZodError): Record<string, FieldErrorKey> {
  const fields: Record<string, FieldErrorKey> = {};
  for (const issue of error.issues) {
    fields[String(issue.path[0] ?? FORM_FIELD)] ??= isFieldErrorKey(issue.message) ? issue.message : "invalid";
  }
  return fields;
}
