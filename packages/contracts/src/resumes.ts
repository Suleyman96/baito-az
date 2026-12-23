import { z } from "zod";
import { dateTimeSchema, idSchema } from "./common";

export const RESUME_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

/** The file itself is at GET /resumes/{id} */
export const resumeSchema = z.object({
  id: idSchema,
  fileName: z.string(),
  mimeType: z.enum(RESUME_MIME_TYPES),
  size: z.number().int().positive(),
  createdAt: dateTimeSchema,
});
export type Resume = z.output<typeof resumeSchema>;

/** Any value of `download` asks for a download instead of showing a PDF in place */
export const resumeQuerySchema = z.object({ download: z.string().optional() });
