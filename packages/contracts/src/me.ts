import { z } from "zod";
import { companySummarySchema, dateTimeSchema, emailInput, idSchema, imageSchema, newPasswordInput, personNameInput, phoneInput, whatsappInput } from "./common";
import { LOCALES, ROLES, SOCIAL_KINDS } from "./enums";
import type { FieldErrorKey } from "./errors";
import { resumeSchema } from "./resumes";
import { ownWorkerProfileSchema, socialLinksInput } from "./workers";

/** The logged-in user's own account */
export const meSchema = z.object({
  id: idSchema,
  role: z.enum(ROLES),
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  /** A number for WhatsApp other than `phone`, of any country; null when there is none or it is the same */
  whatsappPhone: z.string().nullable(),
  /** The number that gets WhatsApp codes: whatsappPhone, or else phone. confirmed: a code showed that it is the user's */
  codeNumber: z.object({ number: z.string(), confirmed: z.boolean() }).nullable(),
  avatar: imageSchema.nullable(),
  /** As stored (usernames), for the edit form */
  socialLinks: z.record(z.enum(SOCIAL_KINDS), z.string().nullable()),
  /** Job seekers only: the CV sent with new applications, and the work profile */
  resume: resumeSchema.nullable(),
  workerProfile: ownWorkerProfileSchema.nullable(),
  unreadNotifications: z.number().int().nonnegative(),
  /** Offers received (job seeker) or answers to offers (employer) not looked at yet */
  unseenOffers: z.number().int().nonnegative(),
  /** Conversations with something new in them */
  unreadChats: z.number().int().nonnegative(),
  // Employers only. The defaults are for answers kept from before these fields
  /** What others see instead of the name; the rest is at GET /me/company */
  company: companySummarySchema.nullable().default(null),
  /** Applications that came or were withdrawn and were not opened since */
  newApplications: z.number().int().nonnegative().default(0),
  /** Jobs that an admin approved or rejected, not looked at since */
  newJobDecisions: z.number().int().nonnegative().default(0),
  createdAt: dateTimeSchema,
});
export type Me = z.output<typeof meSchema>;

/**
 * PATCH /me: only the fields sent change; null clears a contact. The server answers contactRequired when
 * the account would be left with neither email nor phone. A new email or phone, or removing one, needs
 * `currentPassword`: without it the server answers currentPasswordRequired. `locale` is the language of the
 * message that goes to the old email.
 */
export const updateMeBodySchema = z
  .object({
    name: personNameInput.optional(),
    email: emailInput.optional(),
    phone: phoneInput.optional(),
    socialLinks: socialLinksInput.optional(),
    currentPassword: z.string().optional(),
    locale: z.enum(LOCALES).default("az"),
  })
  .superRefine(({ email, phone }, ctx) => {
    if (email === null && phone === null) ctx.addIssue({ code: "custom", path: ["email"], message: "contactRequired" satisfies FieldErrorKey });
  });
export type UpdateMeBody = z.input<typeof updateMeBodySchema>;

/**
 * PUT /me/whatsapp. `number` null, or the same as the phone: no number of its own. `shown`: everyone sees it on the public
 * profile. A new number, or removing one, needs `currentPassword`, as in PATCH /me
 */
export const whatsappBodySchema = z.object({ number: whatsappInput, shown: z.boolean(), currentPassword: z.string().optional() });
export type WhatsappBody = z.input<typeof whatsappBodySchema>;

/** DELETE /me: `confirm` is the user's tick in the "delete my profile" box */
export const deleteMeBodySchema = z.object({
  confirm: z.literal(true, "confirmRequired" satisfies FieldErrorKey),
  password: z.string("currentPasswordWrong" satisfies FieldErrorKey).min(1, "currentPasswordWrong"),
});
export type DeleteMeBody = z.input<typeof deleteMeBodySchema>;

/** A completed upload with purpose AVATAR; null removes the photo */
export const avatarBodySchema = z.object({ uploadId: idSchema.nullable() });
export type AvatarBody = z.input<typeof avatarBodySchema>;
export const avatarSchema = z.object({ avatar: imageSchema.nullable() });

/** A completed upload with purpose RESUME; null removes the CV (applications already sent keep theirs) */
export const resumeBodySchema = z.object({ uploadId: idSchema.nullable() });
export type ResumeBody = z.input<typeof resumeBodySchema>;
export const myResumeSchema = z.object({ resume: resumeSchema.nullable() });

/** Every other device is logged out; this session stays */
export const passwordBodySchema = z.object({
  currentPassword: z.string("currentPasswordWrong" satisfies FieldErrorKey).min(1, "currentPasswordWrong"),
  newPassword: newPasswordInput,
});
export type PasswordBody = z.input<typeof passwordBodySchema>;
