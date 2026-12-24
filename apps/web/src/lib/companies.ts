import "server-only";
import { connection } from "next/server";
import { DISTRICT_SLUGS } from "@/config/site";
import { db } from "@/lib/db";
import { cardInclude } from "@/lib/jobs";
import { visible } from "@/server/services/job-search";
import { socialSelect } from "@/lib/social-links";
import { getVisibleAddress } from "@/server/services/company-address";
import type { Viewer } from "@/server/services/result";

type Listed = { jobCount: number; name: string; id: string };
/** The order of the companies list: most jobs first, then by name */
export const byJobCount = (a: Listed, b: Listed) => b.jobCount - a.jobCount || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Each district once, in the order the site lists them */
export const inSiteOrder = (slugs: string[]) => [...new Set(slugs)].sort((a, b) => DISTRICT_SLUGS.indexOf(a) - DISTRICT_SLUGS.indexOf(b));

/** Companies with at least one listed job, most active first. Blocked users' companies are left out. */
export async function getCompaniesWithJobs() {
  // Listings depend on the current time, so this runs per request, never at build time
  await connection();
  const now = new Date();
  const companies = await db.company.findMany({
    where: { owner: { blockedAt: null, deletedAt: null }, jobs: { some: visible(now) } },
    select: {
      id: true,
      name: true,
      description: true,
      owner: { select: { id: true, avatarId: true } },
      jobs: { where: visible(now), select: { location: { select: { district: { select: { slug: true } } } } } },
    },
  });
  return companies
    .map(({ jobs, ...c }) => ({
      ...c,
      jobCount: jobs.length,
      // Where the company hires now
      districts: inSiteOrder(jobs.map((j) => j.location.district.slug)),
    }))
    .sort(byJobCount);
}

/**
 * One company and its listed jobs, or null (missing, or its owner is blocked). `viewer` decides whether a private
 * person's address is in it; without one it is not.
 */
export async function getCompany(id: string, viewer: Pick<Viewer, "id" | "role"> | null = null) {
  await connection();
  const now = new Date();
  const company = await db.company.findFirst({
    where: { id, owner: { blockedAt: null, deletedAt: null } },
    select: {
      id: true,
      name: true,
      nameKey: true,
      description: true,
      phone: true,
      address: true,
      latitude: true,
      longitude: true,
      owner: { select: { id: true, avatarId: true, ...socialSelect } },
      jobs: { where: visible(now), orderBy: { createdAt: "desc" }, include: cardInclude },
    },
  });
  return company && { ...company, address: await getVisibleAddress(viewer, { ...company, ownerId: company.owner.id }) };
}

/** Number of listed jobs per category slug. */
export async function getCategoryCounts() {
  await connection();
  const [categories, counts] = await Promise.all([
    db.category.findMany({ select: { id: true, slug: true } }),
    db.job.groupBy({ by: ["categoryId"], where: visible(new Date()), _count: true }),
  ]);
  const byId = new Map(counts.map((c) => [c.categoryId, c._count]));
  return Object.fromEntries(categories.map((c) => [c.slug, byId.get(c.id) ?? 0])) as Record<string, number>;
}
