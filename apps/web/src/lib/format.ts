import type { Locale } from "@/i18n/config";
import { site } from "@/config/site";
import { regions } from "@/config/regions";
import type { Dictionary } from "@/i18n/dictionaries";

// Fills "{name}" placeholders in a translated string
export function t(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? `{${key}}`));
}

type SalaryLabels = { negotiable: string; from: string; upTo: string };

/** An amount in the page's language: whole ones as they are ("450"), others with 2 decimals ("3,50" / "3.50") */
export function formatAmount(amount: number, locale: Locale) {
  const decimals = Number.isInteger(amount) ? 0 : 2;
  // Chrome writes Azerbaijani numbers the English way ("3.50"), the server does not; Turkish ones are the same everywhere
  return new Intl.NumberFormat(locale === "az" ? "tr" : locale, { minimumFractionDigits: decimals, maximumFractionDigits: 2, useGrouping: false }).format(amount);
}

/** An amount with the currency sign: "450 ₼" */
export const formatMoney = (amount: number, locale: Locale) => `${formatAmount(amount, locale)} ${site.currency}`;

export function formatSalary(
  min: number | null,
  max: number | null,
  labels: SalaryLabels,
  locale: Locale,
) {
  const currency = site.currency;
  const fmt = (n: number) => formatAmount(n, locale);
  if (min && max) return `${fmt(min)}–${fmt(max)} ${currency}`;
  if (min) return t(labels.from, { min: fmt(min), currency });
  if (max) return t(labels.upTo, { max: fmt(max), currency });
  return labels.negotiable;
}

export function formatRelativeDate(date: Date, locale: Locale, now = new Date()) {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds) {
      return rtf.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return rtf.format(0, "minute");
}

export function districtName(dict: Pick<Dictionary, "districts">, slug: string) {
  return dict.districts[slug as keyof Dictionary["districts"]] ?? regions.find((r) => r.slug === slug)?.name ?? slug;
}

// "Car, Zaqatala"; the district's own town is shown on its own: "Zaqatala şəhəri", or "Закатала" in a language with
// its own name for the district (place names are stored in Azerbaijani)
export function formatPlace(location: { name: string; district: { slug: string } }, dict: Pick<Dictionary, "districts">) {
  const district = districtName(dict, location.district.slug);
  const inAzerbaijani = regions.find((r) => r.slug === location.district.slug)?.name;
  if (district !== inAzerbaijani && [inAzerbaijani, `${inAzerbaijani} şəhəri`].includes(location.name)) return district;
  return location.name.startsWith(district) ? location.name : `${location.name}, ${district}`;
}

/** Where a job seeker lives: village and district, never an address */
export function workerPlace(worker: { district: string; location: { name: string } | null }, dict: Pick<Dictionary, "districts">) {
  const district = districtName(dict, worker.district);
  return worker.location && !worker.location.name.startsWith(district) ? `${worker.location.name}, ${district}` : district;
}

/** "640 m" or "3,4 km" in a straight line, with "≈" when the place itself is not exact */
export function formatDistance(meters: number, approximate: boolean, units: { metres: string; kilometres: string }, locale: Locale) {
  const number = (value: number) => new Intl.NumberFormat(locale === "az" ? "tr" : locale, { maximumFractionDigits: 1, useGrouping: false }).format(value);
  const text =
    meters < 950
      ? t(units.metres, { count: Math.max(10, Math.round(meters / 10) * 10) })
      : t(units.kilometres, { count: number(meters < 9950 ? Math.round(meters / 100) / 10 : Math.round(meters / 1000)) });
  return approximate ? `≈ ${text}` : text;
}

/** "20 oktyabr, çərşənbə axşamı, 09:30", always in Azerbaijan time regardless of the server or browser time zone. */
export function formatWorkStart(date: Date, locale: Locale) {
  // Date and time are formatted separately: combined, some locales join them oddly (e.g. "Ç.a./09:30")
  return `${formatWorkDate(date, locale)}, ${formatWorkTime(date, locale)}`;
}

// Chrome has no Azerbaijani month and day names: it writes "M01 8, Fri". The server has them, so both use these instead
const AZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const AZ_SHORT_MONTHS = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avq", "sen", "okt", "noy", "dek"];
const AZ_WEEKDAYS = ["bazar", "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə"];

/** The date in Azerbaijan (UTC+4, no daylight saving), to be read with the getUTC functions */
const inBaku = (date: Date) => new Date(date.getTime() + 4 * 60 * 60 * 1000);

/** "20 oktyabr, çərşənbə axşamı", in Azerbaijan time */
export function formatWorkDate(date: Date, locale: Locale) {
  if (locale !== "az") return new Intl.DateTimeFormat(locale, { timeZone: "Asia/Baku", weekday: "long", day: "numeric", month: "long" }).format(date);
  const day = inBaku(date);
  return `${day.getUTCDate()} ${AZ_MONTHS[day.getUTCMonth()]}, ${AZ_WEEKDAYS[day.getUTCDay()]}`;
}

/** The two lines of a date tile, "20" and "okt", in Azerbaijan time */
export function formatDateTile(date: Date, locale: Locale) {
  const day = inBaku(date);
  return {
    day: String(day.getUTCDate()),
    month: locale === "az" ? AZ_SHORT_MONTHS[day.getUTCMonth()] : new Intl.DateTimeFormat(locale, { timeZone: "Asia/Baku", month: "short" }).format(date).replace(".", ""),
  };
}

/** "09:30", in Azerbaijan time */
export const formatWorkTime = (date: Date, locale: Locale) =>
  new Intl.DateTimeFormat(locale, { timeZone: "Asia/Baku", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);

/** Midnight in Baku (UTC+4, no daylight saving) of the day `now` falls on, plus `days`. */
export function bakuMidnight(now: Date, days = 0) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku" }).format(now);
  return new Date(new Date(`${date}T00:00:00+04:00`).getTime() + days * 24 * 60 * 60 * 1000);
}

/** "245 KB", "1.2 MB" */
export function formatFileSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
