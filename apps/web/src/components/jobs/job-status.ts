import type { JobStatus } from "@/generated/prisma/client";

/** The badge color of an employer's own job */
export const STATUS_TONE = { PENDING: "warning", ACTIVE: "success", CLOSED: "neutral", REJECTED: "error", COMPLETED: "info", ARCHIVED: "neutral" } as const satisfies Record<JobStatus, string>;

/** Past its listing period: archived, or due for the next archive run (already off the site) */
export const shownStatus = (job: { status: JobStatus; expiresAt: Date | null }, now: Date): JobStatus =>
  job.status === "ACTIVE" && job.expiresAt !== null && job.expiresAt <= now ? "ARCHIVED" : job.status;
