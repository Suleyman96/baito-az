import "server-only";
import type { Config, Locations } from "@baito/contracts";
import { MIN_APP_VERSION } from "@/config/app-version";
import { professionGroups, skillGroups } from "@/config/professions";
import { regions } from "@/config/regions";
import { isDistrict } from "@/config/site";
import { locales, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { db } from "@/lib/db";
import { getDistrictPlacesOnMap, visible } from "@/lib/jobs";
import { CODE_MINUTES } from "@/lib/phone-code";
import { whatsApp } from "@/server/whatsapp";
import { fail, ok, type Result } from "./result";

const codeMessages = Object.fromEntries(locales.map((lang) => [lang, getDictionary(lang).phoneCode.message])) as Record<Locale, string>;

/** What the app loads at start: categories with their open jobs, districts, professions and skills. */
export async function getConfig(now = new Date()): Promise<Result<Config>> {
  const [categories, districts] = await Promise.all([
    db.category.findMany({ orderBy: { id: "asc" }, select: { slug: true, _count: { select: { jobs: { where: visible(now) } } } } }),
    db.district.findMany({ select: { slug: true, latitude: true, longitude: true } }),
  ]);
  const centers = new Map(districts.map(({ slug, latitude, longitude }) => [slug, latitude !== null && longitude !== null ? { latitude, longitude } : null]));
  return ok({
    minAppVersion: MIN_APP_VERSION,
    categories: categories.map(({ slug, _count }) => ({ slug, jobCount: _count.jobs })),
    // Listed in Azerbaijani alphabetical order; only those whose places are in the database
    districts: regions.filter(({ slug }) => centers.has(slug)).map(({ slug, name }) => ({ slug, name, center: centers.get(slug) ?? null })),
    professionGroups,
    skillGroups,
    whatsapp: whatsApp && { number: `+${whatsApp.number}`, messages: codeMessages, codeMinutes: CODE_MINUTES },
  });
}

/** The towns and villages of one district. */
export async function getLocations(slug: string): Promise<Result<Locations>> {
  if (!isDistrict(slug)) return fail("NOT_FOUND");
  const places = await getDistrictPlacesOnMap(slug);
  return ok({ items: places.map(({ id, name, latitude, longitude }) => ({ id, name, center: latitude !== null && longitude !== null ? { latitude, longitude } : null })) });
}
