import type { ErrorCode, FieldErrorKey, FORM_FIELD } from "@baito/contracts";

// Services hold the business rules for the website's server actions and for /api/v1. They take the viewer and
// checked input, and return data or an error code. They know nothing about cookies, forms, redirects or refresh.

/** The logged-in user a service acts for */
export type Viewer = {
  id: string;
  name: string;
  role: "SEEKER" | "EMPLOYER" | "ADMIN";
  avatarId: string | null;
  /** false for accounts with a phone only, which cannot reset their password by email */
  hasEmail: boolean;
  /** "none": the account has no number; "confirmed": its owner showed with a WhatsApp code that one is theirs */
  phone: "none" | "unconfirmed" | "confirmed";
  /** The session of this request, kept when the user logs out their other devices */
  sessionId: string;
};

/** Where an anonymous request comes from. ip: null when no trusted source names it, so limits per IP are skipped */
export type Client = { ip: string | null };

export type Failure<Key extends FieldErrorKey = FieldErrorKey> = {
  ok: false;
  code: ErrorCode;
  /** One error key per field; "form" for a problem of no single field */
  fields?: Partial<Record<string, Key>>;
  retryAfterSeconds?: number;
};
export type Result<Data, Key extends FieldErrorKey = FieldErrorKey> = { ok: true; data: Data } | Failure<Key>;

export const ok = <Data>(data: Data) => ({ ok: true as const, data });

export const fail = <Key extends FieldErrorKey>(code: ErrorCode, fields?: Partial<Record<string, Key>>): Failure<Key> => ({ ok: false, code, fields });

export const failForm = <Key extends FieldErrorKey>(code: ErrorCode, key: Key) => fail(code, { ["form" satisfies typeof FORM_FIELD]: key } as Partial<Record<string, Key>>);
