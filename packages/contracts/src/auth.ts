import { z } from "zod";
import { dateTimeSchema, emailInput, newPasswordInput, personNameInput, phoneInput, whatsappInput } from "./common";
import { LOCALES } from "./enums";
import type { FieldErrorKey } from "./errors";
import { meSchema } from "./me";
import { EMAIL, isCompanyName, MAX_EMAIL_LENGTH, squeezeSpaces } from "./validation-rules";

/** Shown in the user's device list, e.g. "iPhone 15" */
const deviceName = z.string().trim().max(100).transform((value) => value || null).nullable().default(null);

const companyName = z
  .string()
  .nullable()
  .default(null)
  .transform((value, ctx) => {
    const name = squeezeSpaces(value ?? "");
    if (name.length > 100) ctx.addIssue({ code: "custom", message: "companyNameLong" satisfies FieldErrorKey });
    else if (name && !isCompanyName(name)) ctx.addIssue({ code: "custom", message: "companyNameInvalid" satisfies FieldErrorKey });
    return name || null;
  });

/** At least one of email, phone and whatsappPhone. companyName is for employers with a company; ignored for job seekers */
export const registerBodySchema = z
  .object({
    role: z.enum(["SEEKER", "EMPLOYER"]).default("SEEKER"),
    name: personNameInput,
    email: emailInput.default(null),
    phone: phoneInput.default(null),
    /** When it is not the contact number; of any country. Counts as a contact */
    whatsappPhone: whatsappInput.default(null),
    password: newPasswordInput,
    companyName,
    /** The user ticked the box for the Terms of Use and the Privacy Policy */
    acceptTerms: z.literal(true, "termsRequired" satisfies FieldErrorKey),
    deviceName,
  })
  .superRefine(({ email, phone, whatsappPhone }, ctx) => {
    if (!email && !phone && !whatsappPhone) ctx.addIssue({ code: "custom", path: ["email"], message: "contactRequired" satisfies FieldErrorKey });
  })
  .transform((body) => (body.role === "EMPLOYER" ? body : { ...body, companyName: null }));
export type RegisterBody = z.input<typeof registerBodySchema>;

/** identifier: an email or a mobile number in any usual way of writing it */
export const loginBodySchema = z.object({
  identifier: z.string("invalidCredentials" satisfies FieldErrorKey).trim().min(1, "invalidCredentials"),
  password: z.string("invalidCredentials" satisfies FieldErrorKey).min(1, "invalidCredentials"),
  deviceName,
});
export type LoginBody = z.input<typeof loginBodySchema>;

/** Answer to registering and logging in. `token` is shown only here: keep it in the phone's secure storage */
export const authSessionSchema = z.object({
  token: z.string().min(32),
  /** Moves forward while the app is used */
  expiresAt: dateTimeSchema,
  user: meSchema,
});
export type AuthSession = z.output<typeof authSessionSchema>;

/** Emails a link that opens the website. The answer is the same whether or not the account exists */
export const passwordResetBodySchema = z.object({
  email: z
    .string("emailInvalid" satisfies FieldErrorKey)
    .trim()
    .toLowerCase()
    .max(MAX_EMAIL_LENGTH, "emailInvalid")
    .pipe(z.email({ pattern: EMAIL, error: "emailInvalid" })),
  /** Language of the email */
  locale: z.enum(LOCALES).default("az"),
});
export type PasswordResetBody = z.input<typeof passwordResetBodySchema>;

/** The six digits of a typed or pasted code, also written like "123 456" */
const codeInput = z
  .string("codeInvalid" satisfies FieldErrorKey)
  .transform((value) => value.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "codeInvalid" satisfies FieldErrorKey));

/** A new password with a code from WhatsApp (`whatsapp` of GET /config), for the number the user wrote from */
export const codeResetBodySchema = z.object({
  phone: whatsappInput.pipe(z.string("whatsappInvalid" satisfies FieldErrorKey)),
  code: codeInput,
  newPassword: newPasswordInput,
});
export type CodeResetBody = z.input<typeof codeResetBodySchema>;

/** Shows with a code from WhatsApp that `codeNumber` of GET /me is the user's */
export const confirmPhoneBodySchema = z.object({ code: codeInput });
export type ConfirmPhoneBody = z.input<typeof confirmPhoneBodySchema>;
