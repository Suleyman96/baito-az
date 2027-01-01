import { z } from "zod";
import { idSchema, textInput } from "./common";
import { REPORT_REASONS, REPORT_TARGETS } from "./enums";

export const MAX_REPORT_DETAILS = 1000;

/** targetId is a job, user, review or offer id. Reporting the same thing again changes nothing */
export const reportBodySchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: idSchema,
  reason: z.enum(REPORT_REASONS),
  details: textInput(MAX_REPORT_DETAILS, "textTooLong"),
});
export type ReportBody = z.input<typeof reportBodySchema>;

/** Reports the other person of a conversation. The admins get a copy of their latest messages; sent again, the report is brought up to date */
export const chatReportBodySchema = reportBodySchema.pick({ reason: true, details: true });
export type ChatReportBody = z.input<typeof chatReportBodySchema>;
