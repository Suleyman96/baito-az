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
  /** The CV as it was sent; null if none was, it was deleted, or the application was withdrawn */
  resume: z.object({ id: idSchema, fileName: z.string() }).nullable(),
  job: jobSummarySchema,
  /**
   * Where to go: the written address of a private person who accepted this application, until the job is completed.
   * null in every other case, also after withdrawing; a company's address is on its own page
   */
  address: z.string().nullable(),
  /** When they applied; applying again after withdrawing sets it anew */
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
});
export type Application = z.output<typeof applicationSchema>;

/** Newest first */
export const applicationsPageSchema = pageOf(applicationSchema);
export type ApplicationsPage = z.output<typeof applicationsPageSchema>;
