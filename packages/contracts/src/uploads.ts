import { z } from "zod";
import { dateTimeSchema, idSchema } from "./common";
import { UPLOAD_PURPOSES, UPLOAD_STATUSES } from "./enums";
import type { FieldErrorKey } from "./errors";
import { RESUME_MIME_TYPES } from "./resumes";

export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

/** The keys of a file that is too big: the server answers TOO_LARGE (413) for them, not VALIDATION */
export const TOO_LARGE_KEYS = ["imageTooLarge", "resumeTooLarge"] as const satisfies readonly FieldErrorKey[];

/** JOB_IMAGE is for employers, PORTFOLIO and RESUME for job seekers */
export const uploadBodySchema = z
  .object({
    purpose: z.enum(UPLOAD_PURPOSES),
    fileName: z.string().min(1).max(255),
    mimeType: z.string().max(100),
    /** Bytes */
    size: z.number().int().positive(),
  })
  .superRefine(({ purpose, mimeType, size }, ctx) => {
    const resume = purpose === "RESUME";
    const allowed: readonly string[] = resume ? RESUME_MIME_TYPES : IMAGE_MIME_TYPES;
    const add = (field: string, message: FieldErrorKey) => ctx.addIssue({ code: "custom", path: [field], message });
    if (!allowed.includes(mimeType)) add("mimeType", resume ? "resumeType" : "imageType");
    if (size > (resume ? MAX_RESUME_BYTES : MAX_IMAGE_BYTES)) add("size", resume ? "resumeTooLarge" : "imageTooLarge");
  });
export type UploadBody = z.input<typeof uploadBodySchema>;

/** Where to send the file: one request with this method and these headers, the file as its body, before expiresAt */
export const uploadTicketSchema = z.object({
  id: idSchema,
  url: z.url(),
  method: z.enum(["PUT", "POST"]),
  headers: z.record(z.string(), z.string()),
  expiresAt: dateTimeSchema,
});
export type UploadTicket = z.output<typeof uploadTicketSchema>;

/** After /complete: the type and size the server found in the file itself. Send `id` as uploadId */
export const uploadSchema = z.object({
  id: idSchema,
  purpose: z.enum(UPLOAD_PURPOSES),
  status: z.enum(UPLOAD_STATUSES),
  fileName: z.string().nullable(),
  mimeType: z.string(),
  size: z.number().int().positive(),
});
export type Upload = z.output<typeof uploadSchema>;
