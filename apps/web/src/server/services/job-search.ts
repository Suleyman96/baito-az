import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { EmploymentType, PayPeriod } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { districtsNamed } from "@/lib/district-search";

// Which jobs a search finds: the one place for the website's list, the API's list and the map, so they never differ

/** Values of one filter are joined with "or", different filters with "and" */
export type JobSearch = {
  /** Found in the title, description, company, town or village, or the start of a district's name in any language */
  q?: string;
  types?: EmploymentType[];
  categories?: string[];
  districts?: string[];
  locationId?: number;
  companyId?: string;
  pay?: PayPeriod;
  payMin?: number;
  payMax?: number;
  excludeOneDay?: boolean;
};

export const NEWEST_FIRST = [{ createdAt: "desc" }, { id: "desc" }] as const satisfies Prisma.JobOrderByWithRelationInput[];

/**
 * Publicly listed and open to applications: approved, posted by a user who is not blocked, and within its
 * listing period (src/lib/job-expiry.ts). The period is checked here, so a job leaves the site the moment
 * it ends, whenever the archive run (src/lib/job-archive.ts) gets to it.
 */
export function visible(now: Date) {
  return { ...published, expiresAt: { gt: now } } satisfies Prisma.JobWhereInput;
}

const published = {
  status: "ACTIVE",
  company: { owner: { blockedAt: null, deletedAt: null } },
} satisfies Prisma.JobWhereInput;

export const workStarted = (now: Date) => ({ employmentType: "ONE_DAY", workStart: { lte: now } }) satisfies Prisma.JobWhereInput;

/** A one-day job from its start until the archive run: not listed any more, but whoever opens it is told why */
export const justStarted = (now: Date) => ({ ...published, ...workStarted(now) }) satisfies Prisma.JobWhereInput;

/** Why a job that is not visible() takes no applications */
export async function unavailableReason(id: string, now: Date) {
  return (await db.job.count({ where: { id, ...justStarted(now) } })) > 0 ? "jobStarted" : "jobUnavailable";
}

/**
 * Jobs whose pay range overlaps [min, max]. A job states a range (salaryMin–salaryMax) or one bound;
 * jobs with no amount ("negotiable") never match an amount filter.
 */
function payOverlaps(min?: number, max?: number): Prisma.JobWhereInput[] {
  const where: Prisma.JobWhereInput[] = [];
  if (min) where.push({ OR: [{ salaryMax: { gte: min } }, { salaryMax: null, salaryMin: { gte: min } }] });
  if (max) where.push({ OR: [{ salaryMin: { lte: max } }, { salaryMin: null, salaryMax: { lte: max } }] });
  return where;
}

function mentions(text: string): Prisma.JobWhereInput {
  const contains = { contains: text, mode: "insensitive" } as const;
  return {
    OR: [
      { title: contains },
      { description: contains },
      { company: { name: contains } },
      { location: { name: contains } },
      { location: { district: { slug: { in: districtsNamed(text) } } } },
    ],
  };
}

/** The listed jobs that match every filter given. */
export function searchConditions({ q, types, categories, districts, locationId, companyId, pay, payMin, payMax, excludeOneDay }: JobSearch, now: Date): Prisma.JobWhereInput {
  return {
    AND: [
      visible(now),
      ...payOverlaps(payMin, payMax),
      ...(excludeOneDay ? [{ employmentType: { not: "ONE_DAY" as const } }] : []),
      ...(q ? [mentions(q)] : []),
    ],
    payPeriod: pay,
    companyId,
    locationId,
    employmentType: types && { in: types },
    category: categories && { slug: { in: categories } },
    location: districts && { district: { slug: { in: districts } } },
  };
}
