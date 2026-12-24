import type { JobCard } from "@baito/contracts";

import { dictionaries, fill, type Strings } from "@/i18n";

import { categoryLook } from "./categories";

type Pay = JobCard["pay"];

/** Azerbaijan is four hours ahead of UTC all year, and jobs are always shown in its time, wherever the phone is */
const azerbaijanOffset = 4 * 60 * 60 * 1000;
export const toAzerbaijan = (moment: string | number) => new Date(new Date(moment).getTime() + azerbaijanOffset);
const twoDigits = (value: number) => String(value).padStart(2, "0");

/** "45", or "3,50" when it is not whole */
function formatNumber(value: number, strings: Strings): string {
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return text.replace(".", strings.format.decimalSeparator);
}

/** "45 ₼" */
export const formatMoney = (amount: number, strings: Strings) => `${formatNumber(amount, strings)}\u00A0₼`;

/** "45 ₼", "450–600 ₼", "450 ₼-dan" or "Razılaşma ilə". A one-day job has one exact amount */
export function formatPay({ pay, employmentType }: Pick<JobCard, "pay" | "employmentType">, strings: Strings): string {
  const { min, max } = pay;
  if (min !== null && max !== null) {
    return min === max ? formatMoney(min, strings) : `${formatNumber(min, strings)}–${formatMoney(max, strings)}`;
  }
  if (min !== null) {
    const amount = formatMoney(min, strings);
    return employmentType === "ONE_DAY" ? amount : fill(strings.format.payFrom, { amount });
  }
  if (max !== null) return fill(strings.format.payUpTo, { amount: formatMoney(max, strings) });
  return strings.format.payByAgreement;
}

export const isPayByAgreement = ({ min, max }: Pay) => min === null && max === null;

/** "640 m", "3,4 km", with "≈" when the place is not exact; null without a distance */
export function formatDistance({ distanceMeters, position }: JobCard, strings: Strings): string | null {
  if (distanceMeters === null) return null;
  const tenthsOfKm = Math.round(distanceMeters / 100);
  const text =
    distanceMeters < 950
      ? fill(strings.format.metres, { count: Math.max(10, Math.round(distanceMeters / 10) * 10) })
      : fill(strings.format.kilometres, {
          count: String(tenthsOfKm >= 100 ? Math.round(tenthsOfKm / 10) : tenthsOfKm / 10).replace(
            ".",
            strings.format.decimalSeparator,
          ),
        });
  return position?.approximate ? `≈ ${text}` : text;
}

/** How long a one-day job takes: "5 saat" */
export const formatDuration = ({ durationHours }: JobCard, strings: Strings): string | null =>
  durationHours === null ? null : fill(strings.format.hours, { count: durationHours });

/** "09:00–14:00" */
export function formatHours({ workStart, durationHours }: Pick<JobCard, "workStart" | "durationHours">): string | null {
  if (!workStart) return null;
  const start = toAzerbaijan(workStart);
  const time = (date: Date) => `${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())}`;
  if (durationHours === null) return time(start);
  return `${time(start)}–${time(new Date(start.getTime() + durationHours * 60 * 60 * 1000))}`;
}

/** The calendar day in Azerbaijan */
export function formatDate(moment: string, strings: Strings) {
  const date = toAzerbaijan(moment);
  const { format } = strings;
  const day = date.getUTCDate();
  const month = date.getUTCMonth();
  const monthShort = format.monthsShort[month] ?? "";
  return {
    day: String(day),
    monthShort,
    short: fill(format.dateShort, { day, month: monthShort }),
    long: fill(format.dateLong, {
      day,
      month: format.months[month] ?? "",
      weekday: format.weekdays[date.getUTCDay()] ?? "",
    }),
  };
}

/** "24 dek, 19:05" */
export function formatMoment(moment: string, strings: Strings): string {
  const date = toAzerbaijan(moment);
  return `${formatDate(moment, strings).short}, ${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())}`;
}

export const isWithinDays = (moment: string, days: number, now = Date.now()) =>
  new Date(moment).getTime() - now < days * 24 * 60 * 60 * 1000;

export type DistrictName = (slug: string) => string;

const azerbaijaniDistricts: Record<string, string | undefined> = dictionaries.az.district;

/**
 * "Car, Zaqatala"; a district's own town is shown on its own: "Zaqatala şəhəri", or "Закатала" in a language with its
 * own name for the district, because the API sends the names of towns in Azerbaijani. As formatPlace of the website
 */
export function formatPlace({ place }: Pick<JobCard, "place">, districtName: DistrictName): string {
  const district = districtName(place.district);
  if (!place.name) return district;
  const inAzerbaijani = azerbaijaniDistricts[place.district];
  if (inAzerbaijani && district !== inAzerbaijani && [inAzerbaijani, `${inAzerbaijani} şəhəri`].includes(place.name)) {
    return district;
  }
  return place.name.startsWith(district) ? place.name : `${place.name}, ${district}`;
}

const walkingMetresPerMinute = 80;
const longestWalkMetres = 2000;

/** "≈ 12 dəq piyada" for a place close by. Along streets it is farther than the straight line, so it is only a guess */
export function formatWalk({ distanceMeters }: Pick<JobCard, "distanceMeters">, strings: Strings): string | null {
  if (distanceMeters === null || distanceMeters > longestWalkMetres) return null;
  return fill(strings.format.walk, {
    minutes: Math.max(1, Math.round((distanceMeters * 1.25) / walkingMetresPerMinute)),
  });
}

/** "245 KB", "1,2 MB" */
export const formatFileSize = (bytes: number, strings: Strings) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1).replace(".", strings.format.decimalSeparator)} MB`;

/** Everything a job card says, as one sentence for screen readers */
export function describeJob(job: JobCard, strings: Strings, districtName: DistrictName): string {
  const pay = formatPay(job, strings);
  return [
    job.title,
    strings.category[categoryLook(job.category)],
    job.company.name,
    job.workStart && formatDate(job.workStart, strings).long,
    isPayByAgreement(job.pay) ? pay : `${pay} / ${strings.payPeriod[job.pay.period]}`,
    formatPlace(job, districtName),
    formatDistance(job, strings),
  ]
    .filter(Boolean)
    .join(", ");
}
