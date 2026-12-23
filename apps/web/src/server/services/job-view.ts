import "server-only";
import type { JobCard, JobSummary } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { DELETED_USER_NAME } from "@/lib/auth/delete-account";
import { db } from "@/lib/db";
import { lastListedDay } from "@/lib/job-expiry";
import { visible } from "@/lib/jobs";
import { appUrl } from "@/lib/notification-email";

// How the API shows a job. The website's own card query is cardInclude in lib/jobs.ts

export const apiImage = (id: string) => ({ id, url: `${appUrl()}/api/images/${id}` });

export const companySelect = { id: true, name: true, nameKey: true, owner: { select: { avatarId: true, deletedAt: true } } } as const satisfies Prisma.CompanySelect;
type CompanyRow = Prisma.CompanyGetPayload<{ select: typeof companySelect }>;

export const toCompany = ({ id, name, nameKey, owner }: CompanyRow) => ({
  id,
  // A private person's company has their own name, which goes when they delete their account
  name: owner.deletedAt ? DELETED_USER_NAME : name,
  logo: owner.avatarId ? apiImage(owner.avatarId) : null,
  isPrivatePerson: nameKey === null,
});

export const jobSummarySelect = { id: true, title: true, employmentType: true, status: true, company: { select: companySelect } } as const satisfies Prisma.JobSelect;
type JobSummaryRow = Prisma.JobGetPayload<{ select: typeof jobSummarySelect }>;

export const toJobSummary = ({ id, title, employmentType, status, company }: JobSummaryRow, open: boolean): JobSummary => ({
  id,
  title,
  employmentType,
  status,
  open,
  company: toCompany(company),
});

export const jobCardSelect = {
  id: true, title: true, employmentType: true, salaryMin: true, salaryMax: true, payPeriod: true, workStart: true, durationHours: true, workersNeeded: true,
  latitude: true, longitude: true, geoExact: true, createdAt: true, expiresAt: true,
  category: { select: { slug: true } },
  company: { select: companySelect },
  location: { select: { id: true, name: true, district: { select: { slug: true } } } },
  images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
} as const satisfies Prisma.JobSelect;
type JobCardRow = Prisma.JobGetPayload<{ select: typeof jobCardSelect }>;

/** Without a distance: only the endpoints that read X-Position know one */
export function toJobCard(job: JobCardRow, saved: boolean): JobCard {
  const { latitude, longitude, location, images } = job;
  const company = toCompany(job.company);
  return {
    id: job.id,
    title: job.title,
    employmentType: job.employmentType,
    category: job.category.slug,
    company,
    place: { district: location.district.slug, locationId: location.id, name: location.name },
    position: latitude !== null && longitude !== null ? { latitude, longitude, approximate: !job.geoExact || company.isPrivatePerson } : null,
    distanceMeters: null,
    pay: { min: job.salaryMin, max: job.salaryMax, period: job.payPeriod },
    workStart: job.workStart?.toISOString() ?? null,
    durationHours: job.durationHours,
    workersNeeded: job.workersNeeded,
    image: images[0] ? apiImage(images[0].id) : null,
    createdAt: job.createdAt.toISOString(),
    // Every job that was ever listed has an end
    lastDay: lastListedDay(job.expiresAt ?? job.createdAt),
    saved,
  };
}

/** Which of these jobs are listed now */
export async function getListedIds(jobIds: string[], now = new Date()): Promise<Set<string>> {
  const jobs = await db.job.findMany({ where: { id: { in: jobIds }, ...visible(now) }, select: { id: true } });
  return new Set(jobs.map(({ id }) => id));
}
