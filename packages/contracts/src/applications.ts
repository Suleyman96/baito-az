import { z } from "zod";
import { dateTimeSchema, idSchema, jobSummarySchema, pageOf, textInput } from "./common";
import { APPLICATION_STATUSES } from "./enums";

export const MAX_APPLICATION_MESSAGE = 1000;

/** The current CV is sent along by the server */
export const applyBodySchema = z.object({ message: textInput(MAX_APPLICATION_MESSAGE, "messageLong") });
export type ApplyBody = z.input<typeof applyBodySchema>;

export const applicationSchema = z.object({
  id: idSchema,
  status: z.enum(APPLICATION_STATUSES),
  message: z.string().nullable(),
  /** The CV as it was sent; null if none was, or it was deleted */
  resume: z.object({ id: idSchema, fileName: z.string() }).nullable(),
  job: jobSummarySchema,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
});
export type Application = z.output<typeof applicationSchema>;

/** Newest first */
export const applicationsPageSchema = pageOf(applicationSchema);
export type ApplicationsPage = z.output<typeof applicationsPageSchema>;
