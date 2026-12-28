import type { JobCard, JobPin, UserPosition } from "@baito/contracts";
import { site } from "@/config/site";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { distanceKm, type Point } from "@/lib/geo";
import { districtName, formatAmount, formatDistance, formatMoney, formatPlace, formatSalary, t } from "@/lib/format";
import type { PinGroup, Region } from "./areas";
import type { PinView } from "./canvas";

// How the jobs of the map are written, on their pins and in the list beside it

export type MapTexts = Pick<Dictionary, "map" | "mapControls" | "job" | "jobType" | "districts" | "saved"> & { retry: string; loading: string; unavailableJob: string; noResults: string };

/** A pin, or a job card of the API, with its distance when the visitor said where they are */
export type MapJob = JobPin & { distanceMeters: number | null };

/** With a position: nearest first. The distance is worked out here, so the map never sends the position anywhere. */
export function withDistances(pins: JobPin[], visitor: UserPosition | null): MapJob[] {
  if (!visitor) return pins.map((pin) => ({ ...pin, distanceMeters: null }));
  return pins
    .map((pin) => ({ ...pin, distanceMeters: Math.round(distanceKm(visitor, pin.position) * 1000) }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/** Jobs of the API's list for the same rows; one without a position keeps its place at the end */
export type ListedJob = Omit<MapJob, "position"> & Pick<JobCard, "position">;

export function placeText({ place }: Pick<JobPin, "place">, dict: Pick<Dictionary, "districts">) {
  const { name, district } = place;
  return name === null ? districtName(dict, district) : formatPlace({ name, district: { slug: district } }, dict);
}

export function distanceText({ distanceMeters, position }: Pick<ListedJob, "distanceMeters" | "position">, texts: MapTexts, lang: Locale) {
  return distanceMeters === null ? null : formatDistance(distanceMeters, position?.approximate ?? false, texts.map, lang);
}

type Pay = JobPin["pay"];

/** The fields that JobPay reads */
export const payFields = ({ min, max, period }: Pay) => ({ salaryMin: min, salaryMax: max, payPeriod: period });

/** As short as a pin needs it: "640 ₼", "400–600 ₼", "40+ ₼", "≤ 600 ₼" */
export function pinPay({ min, max, period }: Pay, texts: MapTexts, lang: Locale) {
  if (min === null && max === null) return texts.map.payByAgreement;
  if (min !== null && max !== null) return formatSalary(min, max, texts.job, lang);
  if (max !== null) return `≤ ${formatMoney(max, lang)}`;
  // A monthly amount alone means "from"; the others are exact
  return period === "MONTH" ? `${formatAmount(min!, lang)}+ ${site.currency}` : formatMoney(min!, lang);
}

/** "Satıcı, 640 ₼ / ay, Zaqatala şəhəri, təxmini yer" */
function pinLabel(job: JobPin, texts: MapTexts, lang: Locale) {
  const { min, max, period } = job.pay;
  const amount = min !== null && max === null && period !== "MONTH" ? formatMoney(min, lang) : formatSalary(min, max, texts.job, lang);
  const pay = min === null && max === null ? amount : `${amount} ${texts.job.per[period]}`;
  return [job.title, pay, placeText(job, texts), job.position.approximate && texts.map.approximatePlace].filter(Boolean).join(", ");
}

/** `lit`: ids of the jobs whose pin stands out, because it was chosen or its row is pointed at */
export function toPinViews(groups: PinGroup[], lit: string[], texts: MapTexts, lang: Locale): PinView[] {
  return groups.map(({ id, latitude, longitude, pins }) => {
    const [job] = pins;
    const common = { id, latitude, longitude, chosen: pins.some((pin) => lit.includes(pin.id)) };
    if (pins.length > 1) {
      const places = [...new Set(pins.map((pin) => placeText(pin, texts)))];
      const text = t(texts.map.group, { count: pins.length });
      return { ...common, look: "group", text, label: `${text}: ${places.slice(0, 3).join("; ")}${places.length > 3 ? "…" : ""}` };
    }
    const { approximate } = job.position;
    return { ...common, look: approximate ? "approximate" : "exact", text: `${approximate ? "≈ " : ""}${pinPay(job.pay, texts, lang)}`, label: pinLabel(job, texts, lang) };
  });
}

/** From this height of the map, in degrees, the circles are large enough to be seen */
const AREAS_BELOW = 0.4;

/** Where to draw a circle: around approximate jobs that have their own pin, or that share one point */
export function approximateAreas(groups: PinGroup[], region: Region): Point[] {
  if (region.latitudeDelta >= AREAS_BELOW) return [];
  return groups.filter(({ pins }) => pins.every(({ position }) => position.approximate)).map(({ latitude, longitude }) => ({ latitude, longitude }));
}
