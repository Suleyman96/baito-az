import { z } from "zod";
import { dateTimeSchema, pageOf } from "./common";
import { jobCardSchema } from "./jobs";

/** open: false = the job closed or expired after it was saved; GET /jobs/{id} answers 404 for it */
export const savedJobSchema = z.object({ savedAt: dateTimeSchema, open: z.boolean(), job: jobCardSchema });
export type SavedJob = z.output<typeof savedJobSchema>;

/** Last saved first */
export const savedJobsPageSchema = pageOf(savedJobSchema);
export type SavedJobsPage = z.output<typeof savedJobsPageSchema>;
