import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { locales } from "@/i18n/config";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/notification-email";
import { NEWEST_FIRST, visible } from "@/server/services/job-search";

const PAGES = ["", "/jobs", "/categories", "/companies", "/workers", "/about", "/privacy-policy", "/terms"];
// Each job is listed once per language. More would not fit in one answer of the host (4.5 MB); older jobs are still found through the lists
const MAX_JOBS = 1000;

/** The pages search engines should know. Not the profiles of people and companies: those are only found by following a link. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Jobs come and go, so this is made for every request, never while building
  await connection();
  const jobs = await db.job.findMany({ where: visible(new Date()), orderBy: NEWEST_FIRST, take: MAX_JOBS, select: { id: true, updatedAt: true } });
  return [...PAGES.flatMap((path) => inEveryLanguage(path)), ...jobs.flatMap(({ id, updatedAt }) => inEveryLanguage(`/jobs/${id}`, updatedAt))];
}

function inEveryLanguage(path: string, lastModified?: Date): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(locales.map((lang) => [lang, `${appUrl()}/${lang}${path}`]));
  return locales.map((lang) => ({ url: languages[lang], lastModified, alternates: { languages } }));
}
