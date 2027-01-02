import { z } from "zod";
import { dateTimeSchema, idSchema, imageSchema, pageOf, pageQueryShape, ratingSchema } from "./common";
import { APPLICATION_STATUSES } from "./enums";
import { resumeSchema } from "./resumes";

// Applications to an employer's jobs

/** What an employer can answer. The website's buttons give ACCEPTED and REJECTED */
export const ANSWER_STATUSES = ["NEW", "REVIEWED", "ACCEPTED", "REJECTED"] as const;

export const receivedApplicationsQuerySchema = z.object({ /** One of the employer's jobs */ jobId: idSchema.optional(), ...pageQueryShape });
export type ReceivedApplicationsQuery = z.output<typeof receivedApplicationsQuerySchema>;

const applicantShape = { id: idSchema, name: z.string(), avatar: imageSchema.nullable() };
const receivedShape = {
  id: idSchema,
  status: z.enum(APPLICATION_STATUSES),
  /** It came, or was withdrawn, since the employer last opened it */
  isNew: z.boolean(),
  hasResume: z.boolean(),
  applicant: z.object(applicantShape),
  job: z.object({ id: idSchema, title: z.string() }),
  createdAt: dateTimeSchema,
};
export const receivedApplicationSchema = z.object(receivedShape);
export type ReceivedApplication = z.output<typeof receivedApplicationSchema>;

/** Newest first. newCount: of all jobs, whatever the filter */
export const receivedApplicationsPageSchema = pageOf(receivedApplicationSchema).extend({ newCount: z.number().int().nonnegative() });
export type ReceivedApplicationsPage = z.output<typeof receivedApplicationsPageSchema>;

/** Of a withdrawn application only the name, photo and dates are left: message, CV, phone and email are null */
export const receivedApplicationDetailSchema = z.object({
  ...receivedShape,
  applicant: z.object({
    ...applicantShape,
    memberSince: dateTimeSchema,
    rating: ratingSchema,
    phone: z.string().nullable(),
    email: z.string().nullable(),
    /** false: blocked or deleted, so GET /workers/{id} does not answer and nobody can write to them */
    hasPage: z.boolean(),
  }),
  message: z.string().nullable(),
  /** The file is at GET /resumes/{id} */
  resume: resumeSchema.omit({ createdAt: true }).nullable(),
  /** Hiring is still possible: not for work that is over */
  canAccept: z.boolean(),
  /** Not once someone who was accepted has begun to work */
  canReject: z.boolean(),
  /** Of the last answer, or of the withdrawal */
  updatedAt: dateTimeSchema,
});
export type ReceivedApplicationDetail = z.output<typeof receivedApplicationDetailSchema>;

export const answerApplicationBodySchema = z.object({ status: z.enum(ANSWER_STATUSES) });
export type AnswerApplicationBody = z.input<typeof answerApplicationBodySchema>;
