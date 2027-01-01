import { isSettled, type HireJob } from "./hires";
import { z } from "zod";
import type { ResumeErrorKey } from "./resumes";
import { cleanText } from "./validation-rules";

// Rules for applying and for who may see a CV; kept free of the database so they are unit-tested

/** The answers an employer can give */
export const EMPLOYER_STATUSES = ["NEW", "REVIEWED", "ACCEPTED", "REJECTED"] as const;
export type EmployerStatus = (typeof EMPLOYER_STATUSES)[number];
/** WITHDRAWN: the job seeker took it back */
export type ApplicationStatusValue = EmployerStatus | "WITHDRAWN";

/**
 * May the job seeker take their application back? Not after a "no": withdrawing and applying again would be a way
 * around it. Not once they were hired and the work began or is done: they and the employer can then review each other.
 */
export function canWithdraw({ status, answeredAt, job }: { status: ApplicationStatusValue; answeredAt: Date; job: HireJob }, now: Date) {
  if (status === "WITHDRAWN" || status === "REJECTED" || job.status === "COMPLETED") return false;
  return status !== "ACCEPTED" || !isSettled({ hiredAt: answeredAt, job }, now);
}

export type ApplyErrorKey = ResumeErrorKey | "messageLong" | "jobUnavailable" | "jobStarted" | "seekersOnly" | "tooManyRequests";

/** A CV is required for full-time jobs only; part-time and one-day applications may go without. */
export function resumeRequired(employmentType: "FULL_TIME" | "PART_TIME" | "ONE_DAY") {
  return employmentType === "FULL_TIME";
}

export const applySchema = z.object({
  message: z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(1000, "messageLong"))
    .transform((v) => v || undefined),
});

/** Why this seeker cannot apply to this job, or null when they can. */
export function applyProblem(job: { employmentType: "FULL_TIME" | "PART_TIME" | "ONE_DAY" }, hasResume: boolean): ApplyErrorKey | null {
  return resumeRequired(job.employmentType) && !hasResume ? "resumeRequired" : null;
}

type Viewer = { id: string; role: "SEEKER" | "EMPLOYER" | "ADMIN" } | null;

/**
 * May `viewer` open this CV? Its owner, admins, and employers it was sent to with an application.
 * `sentTo` = ids of the employers owning the jobs this CV was attached to.
 * Knowing the URL is never enough: every request is checked against the session.
 */
export function canViewResume(viewer: Viewer, resume: { ownerId: string; sentTo: string[] }) {
  if (!viewer) return false;
  if (viewer.role === "ADMIN" || viewer.id === resume.ownerId) return true;
  return viewer.role === "EMPLOYER" && resume.sentTo.includes(viewer.id);
}
