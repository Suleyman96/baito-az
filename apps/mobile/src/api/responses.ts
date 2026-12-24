import { applicationSchema, endpoints, jobDetailSchema, pageOf, type EndpointKey, type ResponseOf } from "@baito/contracts";
import { z } from "zod";

/**
 * An old version of the app meets statuses that were added after it. With the contract's fixed list one such
 * application would make the whole answer unreadable, so any text is accepted here and the screens show a general
 * status for what they do not know (src/applications/status.ts).
 */
const status = z.string();

const ownApplicationSchema = applicationSchema.extend({ status });
export type OwnApplication = z.output<typeof ownApplicationSchema>;

const jobSchema = jobDetailSchema.extend({
  myApplication: jobDetailSchema.shape.myApplication.unwrap().extend({ status }).nullable(),
});
export type Job = z.output<typeof jobSchema>;

/** Used instead of the contract's own. Every endpoint that answers with an application belongs here */
const tolerantSchemas = {
  getJob: jobSchema,
  apply: ownApplicationSchema,
  withdrawApplication: ownApplicationSchema,
  getMyApplications: pageOf(ownApplicationSchema),
};
type TolerantKey = keyof typeof tolerantSchemas;

/** What a request gives: the contract's answer, except where the app accepts more */
export type AnswerOf<Key extends EndpointKey> = Key extends TolerantKey
  ? z.output<(typeof tolerantSchemas)[Key]>
  : ResponseOf<Key>;

/** null for answers without content, and for files */
export const responseSchema = (key: EndpointKey): z.ZodType | null =>
  Object.hasOwn(tolerantSchemas, key) ? tolerantSchemas[key as TolerantKey] : endpoints[key].response;
