import "server-only";
import { connection } from "next/server";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { DISTRICT_SLUGS } from "@/config/site";
import type { JobFilters } from "@/lib/filters";
import { getVisibleAddress } from "@/server/services/company-address";
import { publicContact } from "@/server/services/job-contact";
import { justStarted, NEWEST_FIRST, searchConditions, visible } from "@/server/services/job-search";
import type { Viewer } from "@/server/services/result";

export { visible };

export const PAGE_SIZE = 10;

/** What a job card shows: company name and logo (the employer's photo), category, place and the first image. */
export const cardInclude = {
  company: { select: { name: true, owner: { select: { avatarId: true } } } },
  category: true,
  location: { include: { district: true } },
  images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
} as const satisfies Prisma.JobInclude;

/** The website's list, by page number. The API's list (services/jobs.ts) has the same conditions and order. */
export async function searchJobs(filters: JobFilters, { excludeOneDay = false } = {}) {
  await connection();
  const { type, category, district, location, page, ...rest } = filters;
  const where = searchConditions(
    {
      ...rest,
      types: type && [type],
      categories: category !== undefined ? [category] : undefined,
      districts: district && [district],
      locationId: location,
      excludeOneDay,
    },
    new Date(),
  );

  const [jobs, total] = await Promise.all([
    db.job.findMany({ where, orderBy: NEWEST_FIRST, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: cardInclude }),
    db.job.count({ where }),
  ]);

  return { jobs, total, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/**
 * A listed job for its page, or a one-day job whose work has just started (`started`): that page only says so and takes
 * nobody any further, so it has no contact. `viewer` decides whether a private person's address is in it; without one it is not.
 * Numbers are only in `contact`, so the page cannot show one the employer keeps to themselves.
 */
export async function getActiveJob(id: string, viewer: Pick<Viewer, "id" | "role"> | null = null) {
  // Whether a job is still listed depends on the current time, so this runs per request
  await connection();
  const now = new Date();
  const job = await db.job.findFirst({
    where: { id, OR: [visible(now), justStarted(now)] },
    include: {
      company: { include: { owner: { select: { avatarId: true } } } },
      category: true,
      location: { include: { district: true } },
      images: { select: { id: true }, orderBy: { position: "asc" } },
    },
  });
  if (!job) return null;
  const { contactMethod, contactPhone, company: { phone, ...company }, ...rest } = job;
  const started = job.expiresAt !== null && job.expiresAt <= now;
  return {
    ...rest,
    company: { ...company, address: await getVisibleAddress(viewer, company, id) },
    started,
    contact: started ? null : publicContact({ contactMethod, contactPhone, company: { phone } }),
  };
}

export function getFilterOptions() {
  return Promise.all([
    db.category.findMany({ orderBy: { id: "asc" } }),
    // Every city and district, in Azerbaijani alphabetical order. Their places are loaded per district
    // (getDistrictPlaces / the locations API), not all ~4,600 at once
    db.district
      .findMany({ select: { id: true, slug: true, latitude: true, longitude: true } })
      .then((ds) => ds.filter((d) => DISTRICT_SLUGS.includes(d.slug)).sort((a, b) => DISTRICT_SLUGS.indexOf(a.slug) - DISTRICT_SLUGS.indexOf(b.slug))),
  ]);
}

/**
 * The places of one city or district for a picker: its city or town first, then settlements and
 * villages. Places the official classification does not list are left out, except `includeId`
 * (one already chosen on a job or profile, so editing it keeps working).
 */
export function getDistrictPlaces(slug: string, includeId?: number) {
  return db.location.findMany({ ...placesOf(slug, includeId), select: { id: true, name: true } });
}

/** The same places with their points, where the map of the job form starts. */
export function getDistrictPlacesOnMap(slug: string, includeId?: number) {
  return db.location.findMany({ ...placesOf(slug, includeId), select: { id: true, name: true, latitude: true, longitude: true } });
}

const placesOf = (slug: string, includeId?: number) =>
  ({
    where: { district: { slug }, OR: [{ code: { not: null } }, ...(includeId ? [{ id: includeId }] : [])] },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  }) satisfies Prisma.LocationFindManyArgs;

/** What an employer is told about an admin's decision */
export const reviewed = { type: { in: ["JOB_APPROVED", "JOB_REJECTED"] } } satisfies Prisma.NotificationWhereInput;

/** All jobs of one employer, any status, for their "My jobs" page. */
export function getJobsByOwner(userId: string) {
  return db.job.findMany({
    where: { company: { ownerId: userId } },
    orderBy: { createdAt: "desc" },
    include: {
      category: true,
      location: { include: { district: true } },
      images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
      applications: { select: { status: true } },
      // The email about its latest archiving, so the employer sees whether it was sent
      archiveNotices: { select: { emailStatus: true }, orderBy: { archivedAt: "desc" }, take: 1 },
      // Whether they have seen the admin's decision
      notifications: { where: reviewed, select: { readAt: true } },
    },
  });
}


/** The employer's latest jobs in short, for their home page. */
export function getLatestOwnJobs(userId: string, take: number) {
  return db.job.findMany({
    where: { company: { ownerId: userId } },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, title: true, status: true, expiresAt: true, applications: { select: { status: true } } },
  });
}

/** A job of this employer (any status), or null if it is someone else's. */
export function getOwnedJob(userId: string, id: string) {
  return db.job.findFirst({
    where: { id, company: { ownerId: userId } },
    include: { location: { include: { district: true } }, company: { select: { nameKey: true } }, images: { select: { id: true }, orderBy: { position: "asc" } } },
  });
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** One-day jobs starting within the next week, soonest first (home page strip). */
export async function getUpcomingOneDayJobs(limit = 4) {
  // Listings depend on the current time, so this runs per request, never at build time
  await connection();
  const now = new Date();
  return db.job.findMany({
    where: { ...visible(now), employmentType: "ONE_DAY", workStart: { gt: now, lt: new Date(now.getTime() + WEEK) } },
    orderBy: { workStart: "asc" },
    take: limit,
    include: cardInclude,
  });
}
