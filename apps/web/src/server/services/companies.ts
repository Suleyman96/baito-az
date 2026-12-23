import "server-only";
import { z } from "zod";
import type { CompaniesPage, CompanyDetail } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { byJobCount, inSiteOrder } from "@/lib/companies";
import { db } from "@/lib/db";
import { getRatingSummaries } from "@/lib/review-queries";
import { presentLinks, socialSelect } from "@/lib/social-links";
import { getVisibleAddress } from "./company-address";
import { visible } from "./job-search";
import { apiImage, companySelect, toCompany } from "./job-view";
import type { PageQuery } from "./pages";
import { fail, ok, type Result } from "./result";

// The public company endpoints. A company is its owner's: blocked and deleted owners' companies are not shown

const REVIEWS_SHOWN = 20;
const NO_RATING = { average: null, count: 0 };

const cardSelect = { ...companySelect, description: true, ownerId: true } as const satisfies Prisma.CompanySelect;

/** The districts each of these companies hires in now */
async function getDistricts(companyIds: string[], now: Date) {
  const rows = await db.job.findMany({
    where: { companyId: { in: companyIds }, ...visible(now) },
    distinct: ["companyId", "locationId"],
    select: { companyId: true, location: { select: { district: { select: { slug: true } } } } },
  });
  return (companyId: string) => inSiteOrder(rows.filter((row) => row.companyId === companyId).map((row) => row.location.district.slug));
}

const cursorSchema = z.object({ jobCount: z.number(), name: z.string(), id: z.string() });

function readCursor(cursor: string) {
  try {
    return cursorSchema.safeParse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))).data;
  } catch {
    return undefined;
  }
}

/** GET /companies: companies that hire now, most jobs first, as on the website. */
export async function listCompanies({ limit, cursor }: PageQuery, now = new Date()): Promise<Result<CompaniesPage>> {
  const after = cursor === undefined ? null : readCursor(cursor);
  if (after === undefined) return fail("VALIDATION", { cursor: "invalid" });

  const counts = await db.job.groupBy({ by: ["companyId"], where: visible(now), _count: true });
  const jobCounts = new Map(counts.map(({ companyId, _count }) => [companyId, _count]));
  const names = await db.company.findMany({ where: { id: { in: [...jobCounts.keys()] } }, select: { id: true, name: true } });
  const rest = names
    .map((company) => ({ ...company, jobCount: jobCounts.get(company.id)! }))
    .sort(byJobCount)
    .filter((company) => !after || byJobCount(after, company) < 0);
  const page = rest.slice(0, limit);

  const ids = page.map(({ id }) => id);
  const [rows, districtsOf] = await Promise.all([db.company.findMany({ where: { id: { in: ids } }, select: cardSelect }), getDistricts(ids, now)]);
  const ratings = await getRatingSummaries(rows.map(({ ownerId }) => ownerId));
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ok({
    items: page.flatMap(({ id, jobCount }) => {
      const row = byId.get(id);
      return row ? [{ ...toCompany(row), description: row.description, jobCount, districts: districtsOf(id), rating: ratings.get(row.ownerId) ?? NO_RATING }] : [];
    }),
    nextCursor: rest.length > limit ? Buffer.from(JSON.stringify(page[page.length - 1])).toString("base64url") : null,
  });
}

/** GET /companies/{id}. Without a login, so a private person's written address is never in it. */
export async function getCompany(id: string, now = new Date()): Promise<Result<CompanyDetail>> {
  const company = await db.company.findFirst({
    where: { id, owner: { blockedAt: null, deletedAt: null } },
    select: { ...cardSelect, phone: true, address: true, latitude: true, longitude: true, owner: { select: { ...companySelect.owner.select, ...socialSelect } } },
  });
  if (!company) return fail("NOT_FOUND");

  const { ownerId, latitude, longitude, owner } = company;
  const [jobCount, districtsOf, ratings, reviews, address] = await Promise.all([
    db.job.count({ where: { companyId: id, ...visible(now) } }),
    getDistricts([id], now),
    getRatingSummaries([ownerId]),
    db.review.findMany({
      where: { subjectId: ownerId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: REVIEWS_SHOWN,
      select: {
        id: true, rating: true, comment: true, createdAt: true,
        author: { select: { id: true, name: true, role: true, avatarId: true, deletedAt: true, company: { select: { id: true, name: true } } } },
        job: { select: { title: true } },
      },
    }),
    getVisibleAddress(null, company),
  ]);
  const summary = toCompany(company);
  return ok({
    ...summary,
    description: company.description,
    jobCount,
    districts: districtsOf(id),
    rating: ratings.get(ownerId) ?? NO_RATING,
    ownerId,
    phone: company.phone,
    address,
    position: latitude !== null && longitude !== null ? { latitude, longitude, approximate: summary.isPrivatePerson } : null,
    socialLinks: presentLinks(owner),
    reviews: reviews.map(({ author: { avatarId, deletedAt, company: authorCompany, ...author }, job, createdAt, ...review }) => ({
      ...review,
      createdAt: createdAt.toISOString(),
      jobTitle: job.title,
      // A private person's company has their own name, which goes when they delete their account
      author: { ...author, avatar: avatarId ? apiImage(avatarId) : null, company: deletedAt ? null : authorCompany },
    })),
  });
}
