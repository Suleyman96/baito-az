// How long a job stays listed, in Baku time. No database here, so it is unit-tested.
//
// Full-time / part-time: one calendar month from publication (approval or reactivation); the employer
// cannot change it. One-day: until the work starts. The returned expiresAt is the first moment the job is no longer listed.

// Azerbaijan has no daylight saving time, so Baku is always UTC+4
const BAKU_OFFSET_MS = 4 * 60 * 60 * 1000;

/** "2026-11-08": the Baku calendar date of a moment */
export function bakuDate(moment: Date): string {
  return new Date(moment.getTime() + BAKU_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * One calendar month later, on the Baku calendar and clock. A day the next month does not have
 * becomes its last day (31 January → 28/29 February).
 */
export function addMonthBaku(moment: Date): Date {
  const local = new Date(moment.getTime() + BAKU_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  local.setUTCFullYear(year, month, Math.min(local.getUTCDate(), lastDay));
  return new Date(local.getTime() - BAKU_OFFSET_MS);
}

/** End of a full-time / part-time listing published at `publishedAt` */
export const monthlyExpiry = (publishedAt: Date) => addMonthBaku(publishedAt);

/** End of a one-day listing: the moment the work starts, when it is too late to apply */
export const oneDayExpiry = (workStart: Date) => workStart;

/** The last listed day of a job, for showing ("active until …"): the day before expiresAt, in Baku */
export const lastListedDay = (expiresAt: Date) => bakuDate(new Date(expiresAt.getTime() - 1));
