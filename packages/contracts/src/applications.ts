import { z } from "zod";
import { dateTimeSchema, idSchema, jobSummarySchema, pageOf, placeSchema, textInput } from "./common";
import { APPLICATION_STATUSES } from "./enums";
import { jobContactSchema } from "./jobs";

export const MAX_APPLICATION_MESSAGE = 1000;

/** The current CV is sent along by the server */
export const applyBodySchema = z.object({ message: textInput(MAX_APPLICATION_MESSAGE, "messageLong") });
export type ApplyBody = z.input<typeof applyBodySchema>;

/** workStart and durationHours: null unless it is a one-day job. contact: as in the job, SITE_ONLY when the employer gives no number */
export const acceptedWorkSchema = z.object({
  workStart: dateTimeSchema.nullable(),
  durationHours: z.number().int().positive().nullable(),
  place: placeSchema,
  contact: jobContactSchema,
  /** The employer's user id, to write to them (/me/chats/{userId}) */
  employerId: idSchema,
});
export type AcceptedWork = z.output<typeof acceptedWorkSchema>;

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
  /**
   * When and where the accepted applicant works, and how to reach the employer, also after the job was closed and its page is gone. null unless the
   * application is accepted, and once the job is completed
   */
  work: acceptedWorkSchema.nullable(),
  /** When they applied; applying again after withdrawing sets it anew */
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
});
export type Application = z.output<typeof applicationSchema>;

/** Newest first */
export const applicationsPageSchema = pageOf(applicationSchema);
export type ApplicationsPage = z.output<typeof applicationsPageSchema>;
