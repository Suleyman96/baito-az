import type { EmploymentType, JobStatus, OfferStatus } from "@/generated/prisma/enums";
import { bakuDate } from "./job-expiry";

// Who was hired for which job, and whether that work is over. No database here, so it is unit-tested

const HOUR = 60 * 60 * 1000;
/** Work without an end date can be reviewed after this long, also when the employer never marks it as completed */
export const REVIEW_AFTER_DAYS = 7;

export type HireJob = {
  status: JobStatus;
  employmentType: EmploymentType;
  completedAt: Date | null;
  /** For a one-day job set only when it was put back on the site with a new date */
  publishedAt: Date | null;
  workStart: Date | null;
  durationHours: number | null;
};

/** `id` is the application's or the offer's. `gone`: the employer or the worker deleted their account */
export type Hire = { source: "application" | "offer"; id: string; jobId: string; workerId: string; employerId: string; hiredAt: Date; gone: boolean; job: HireJob };

/** A "no" or a withdrawal, which ends what an earlier offer agreed on, unless it came after the work (isSettled) */
export type Ended = { jobId: string; workerId: string; appliedAt: Date; endedAt: Date };

/** When a one-day job is over: after its hours or, if they are not known, with its day in Baku. Null for other jobs */
export function workEnd({ employmentType, workStart, durationHours }: HireJob): Date | null {
  if (employmentType !== "ONE_DAY" || !workStart) return null;
  if (durationHours) return new Date(workStart.getTime() + durationHours * HOUR);
  return new Date(new Date(`${bakuDate(workStart)}T00:00:00+04:00`).getTime() + 24 * HOUR);
}

/** An offer can still be accepted after its job is over; nobody worked there because of it */
const inTime = ({ hiredAt, job }: Hire) => [job.completedAt, workEnd(job)].every((end) => !end || hiredAt < end);

/** One entry per worker and job, from accepted applications and accepted offers. The application tells more, so it wins. */
export function mergeHires(applications: Hire[], offers: Hire[], ended: Ended[]): Hire[] {
  const pair = ({ jobId, workerId }: { jobId: string; workerId: string }) => `${jobId}:${workerId}`;
  const ends = new Map(ended.map((each) => [pair(each), each]));
  const hires = new Map(applications.map((each) => [pair(each), each]));
  for (const offer of offers) {
    const end = ends.get(pair(offer));
    const refused = !!end && end.appliedAt > offer.hiredAt && !isSettled(offer, end.endedAt);
    if (!hires.has(pair(offer)) && inTime(offer) && !refused) hires.set(pair(offer), offer);
  }
  return [...hires.values()];
}

/** The one-day job got a new date after this person was hired: they worked on the earlier one, which is no longer known */
export const hasNewDate = ({ hiredAt, job }: Pick<Hire, "hiredAt" | "job">) => job.employmentType === "ONE_DAY" && !!job.publishedAt && job.publishedAt > hiredAt;

/** Full-time and part-time work goes on until the employer marks the job as completed, also when its listing ended. */
export function isPast(hire: Hire, now: Date): boolean {
  if (hire.job.status === "COMPLETED" || hire.gone || hasNewDate(hire)) return true;
  const end = workEnd(hire.job);
  return !!end && end <= now;
}

/** From when the two sides may review each other. Null when one of them is gone */
export function reviewsOpenAt(hire: Hire): Date | null {
  if (hire.gone) return null;
  if (hire.job.status === "COMPLETED" || hasNewDate(hire)) return hire.hiredAt;
  return workEnd(hire.job) ?? new Date(hire.hiredAt.getTime() + REVIEW_AFTER_DAYS * 24 * HOUR);
}

export function canReview(hire: Hire, now: Date): boolean {
  const from = reviewsOpenAt(hire);
  return !!from && from <= now;
}

/**
 * Who was hired is a fact from here on: the employer cannot take the "yes" back, nor the worker their application, or
 * either could stop the other's review. For a one-day job from its start, so that someone who did not come can be
 * reviewed too; for other work from when reviews open.
 */
export function isSettled(hire: Pick<Hire, "hiredAt" | "job">, now: Date): boolean {
  const { hiredAt, job } = hire;
  if (job.status === "COMPLETED" || hasNewDate(hire)) return true;
  if (job.employmentType === "ONE_DAY" && job.workStart) return job.workStart <= now;
  return hiredAt.getTime() + REVIEW_AFTER_DAYS * 24 * HOUR <= now.getTime();
}

/** Either side may call off an accepted offer until that work is settled. One that names no job leads to no reviews */
export function canCancelOffer(offer: { status: OfferStatus; createdAt: Date; respondedAt: Date | null; job: HireJob | null }, now: Date): boolean {
  return offer.status === "ACCEPTED" && !(offer.job && isSettled({ hiredAt: offer.respondedAt ?? offer.createdAt, job: offer.job }, now));
}

/** Nobody can be hired for work that is over: the employer could review someone who never worked there */
export function canHire(job: HireJob, now: Date): boolean {
  const end = workEnd(job);
  return job.status !== "COMPLETED" && !(end && end <= now);
}

const pastSince = (hire: Hire) => {
  const ends = hasNewDate(hire) ? [] : [workEnd(hire.job), hire.job.completedAt].flatMap((end) => (end ? [end.getTime()] : []));
  return ends.length > 0 ? Math.min(...ends) : hire.hiredAt.getTime();
};

/** Current: work with a date first, the next one on top, then the newest hire. Past: the latest first. */
export function sortHires(hires: Hire[], past: boolean): Hire[] {
  const start = ({ job }: Hire) => (job.employmentType === "ONE_DAY" && job.workStart ? job.workStart.getTime() : Infinity);
  const newest = (a: Hire, b: Hire) => b.hiredAt.getTime() - a.hiredAt.getTime();
  return hires.toSorted(past ? (a, b) => pastSince(b) - pastSince(a) || newest(a, b) : (a, b) => (start(a) === start(b) ? newest(a, b) : start(a) - start(b)));
}

/** The hires of each job together, in the order in which the jobs first appear; those for an earlier date by themselves */
export const byJob = (hires: Hire[]): Hire[][] => [...Map.groupBy(hires, (hire) => `${hire.jobId}:${hasNewDate(hire)}`).values()];
