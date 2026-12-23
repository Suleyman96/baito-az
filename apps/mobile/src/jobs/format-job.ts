import { fill, type Strings } from "@/i18n";

import type { Job } from "./types";

const minutesPerDay = 24 * 60;

function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatNumber(value: number, strings: Strings): string {
  return String(value).replace(".", strings.format.decimalSeparator);
}

/** "45" or "450–550" */
export function formatAmount(job: Job): string {
  return job.payMax === undefined ? String(job.payMin) : `${job.payMin}–${job.payMax}`;
}

/** "45 ₼" or "450–550 ₼" */
export function formatPay(job: Job): string {
  return `${formatAmount(job)}\u00A0₼`;
}

export function formatDistance(job: Job, strings: Strings): string | null {
  if (job.distanceKm === undefined) return null;
  return fill(strings.format.kilometres, { count: formatNumber(job.distanceKm, strings) });
}

/** How long the work takes, e.g. "5 saat"; null when the times are not set */
export function formatDuration(job: Job, strings: Strings): string | null {
  if (!job.startTime || !job.endTime) return null;
  let minutes = toMinutes(job.endTime) - toMinutes(job.startTime);
  if (minutes <= 0) minutes += minutesPerDay;
  const count = formatNumber(Math.round((minutes / 60) * 10) / 10, strings);
  return fill(job.employmentType === "ONE_DAY" ? strings.format.hours : strings.format.hoursPerDay, { count });
}

export function formatDate(isoDate: string, strings: Strings) {
  const [year = 0, month = 1, day = 1] = isoDate.split("-").map(Number);
  const { format } = strings;
  // Built from its parts, so the phone's time zone cannot move it to another day
  const weekday = format.weekdays[new Date(year, month - 1, day).getDay()] ?? "";
  const monthShort = format.monthsShort[month - 1] ?? "";
  return {
    day: String(day),
    monthShort,
    short: fill(format.dateShort, { day, month: monthShort }),
    long: fill(format.dateLong, { day, month: format.months[month - 1] ?? "", weekday }),
  };
}

/** Everything a job card says, as one sentence for screen readers */
export function describeJob(job: Job, strings: Strings): string {
  return [
    job.title,
    job.company,
    job.date && formatDate(job.date, strings).long,
    `${formatPay(job)} / ${strings.payPeriod[job.payPeriod]}`,
    formatDistance(job, strings) ?? job.place,
  ]
    .filter(Boolean)
    .join(", ");
}
