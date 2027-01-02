import { z } from "zod";
import { companyNameInput, companySummarySchema, phoneInput, textInput } from "./common";
import { SOCIAL_KINDS } from "./enums";
import type { FieldErrorKey } from "./errors";

// An employer's own company, or what a private person shows as an employer

const wrong = "locationInvalid" satisfies FieldErrorKey;
const pointSchema = z.object({ latitude: z.number(wrong).min(-90, wrong).max(90, wrong), longitude: z.number(wrong).min(-180, wrong).max(180, wrong) }, wrong);
const linkKinds = z.enum(SOCIAL_KINDS).exclude(["whatsapp"]);

/** The logo is the account's photo (PUT /me/avatar), the links are the account's (`socialLinks` of GET /me) */
export const myCompanySchema = companySummarySchema.extend({
  /** null for a private person, who hires under their own name */
  companyName: z.string().nullable(),
  description: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  /** The point on the map as it is stored: rounded for a private person. Jobs can be there (workplace COMPANY) */
  position: pointSchema.nullable(),
});
export type MyCompany = z.output<typeof myCompanySchema>;

/** PUT /me/company replaces these values; null clears one. Of the links only those that are sent change; WhatsApp has its own endpoint */
export const myCompanyBodySchema = z.object({
  /** null: a private person */
  companyName: companyNameInput,
  description: textInput(1000, "descriptionLong"),
  phone: phoneInput,
  address: textInput(200, "addressLong"),
  position: pointSchema.nullable(),
  /** A username, "@username" or a link, as typed; null = none */
  socialLinks: z.partialRecord(linkKinds, z.string().max(200, "socialInvalid" satisfies FieldErrorKey).nullable()).default({}),
});
export type MyCompanyBody = z.input<typeof myCompanyBodySchema>;
