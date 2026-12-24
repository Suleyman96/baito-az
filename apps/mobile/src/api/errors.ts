import { ERROR_STATUS, errorResponseSchema, FORM_FIELD, type ErrorCode, type FieldErrorKey } from "@baito/contracts";

import { fill, type Strings } from "@/i18n";

/** The API's error codes, and the problems that happen before there is an answer from it */
export type ApiErrorCode =
  | ErrorCode
  /** The server could not be reached */
  | "NETWORK"
  | "TIMEOUT"
  /** An answer that does not follow the contract */
  | "BAD_RESPONSE";

type ApiErrorDetails = {
  fields?: Record<string, FieldErrorKey>;
  requestId?: string;
  retryAfterSeconds?: number;
};

export class ApiError extends Error {
  readonly fields: Record<string, FieldErrorKey>;
  readonly requestId?: string;
  readonly retryAfterSeconds?: number;

  constructor(
    readonly code: ApiErrorCode,
    { fields = {}, requestId, retryAfterSeconds }: ApiErrorDetails = {},
  ) {
    super(code);
    this.name = "ApiError";
    this.fields = fields;
    this.requestId = requestId;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const codeByStatus = new Map(
  (Object.entries(ERROR_STATUS) as [ErrorCode, number][]).map(([code, status]) => [status, code]),
);

/** Reads an error answer. One that is not the API's own, such as a proxy's HTML page, is judged by its status */
export function readErrorResponse(status: number, body: unknown, retryAfter: string | null): ApiError {
  const seconds = Number(retryAfter);
  const retryAfterSeconds = retryAfter && seconds > 0 ? seconds : undefined;
  const parsed = errorResponseSchema.safeParse(body);
  if (parsed.success) return new ApiError(parsed.data.error.code, { ...parsed.data.error, retryAfterSeconds });
  return new ApiError(codeByStatus.get(status) ?? (status >= 500 ? "INTERNAL" : "BAD_RESPONSE"), { retryAfterSeconds });
}

/** When the server does not say how long to wait: its limits as written in docs/api.md */
const usualWaitMinutes: Partial<Record<FieldErrorKey, number>> = { tooManyAttempts: 15, tooManyRequests: 60 };

export function fieldErrorText(key: FieldErrorKey, strings: Strings, retryAfterSeconds?: number): string {
  const texts: Partial<Record<FieldErrorKey, string>> = strings.fieldErrors;
  const minutes = retryAfterSeconds ? Math.ceil(retryAfterSeconds / 60) : (usualWaitMinutes[key] ?? 1);
  // Limits per day: "in 1380 min." tells nobody anything
  if (key === "tooManyRequests" && minutes > 120) return fill(strings.errors.waitHours, { hours: Math.ceil(minutes / 60) });
  return fill(texts[key] ?? strings.fieldErrors.invalid, { minutes });
}

/** What went wrong, for the user. A problem of one field is shown at that field instead */
export function errorText(error: unknown, strings: Strings): string {
  if (!(error instanceof ApiError)) return strings.errors.INTERNAL;
  const formError = error.fields[FORM_FIELD];
  if (formError) return fieldErrorText(formError, strings, error.retryAfterSeconds);
  if (error.code === "RATE_LIMITED") return fieldErrorText("tooManyRequests", strings, error.retryAfterSeconds);
  const text = strings.errors[error.code];
  return error.code === "INTERNAL" && error.requestId
    ? `${text} ${fill(strings.errors.requestId, { id: error.requestId })}`
    : text;
}
