import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { GeoSource } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { pickJobPosition, type JobPosition, type Point } from "@/lib/geo";

// Where jobs are on the map. The rules are in pickJobPosition (src/lib/geo.ts); here they get their data

const point = { latitude: true, longitude: true } as const;
const placeSelect = { ...point, district: { select: point } } as const satisfies Prisma.LocationSelect;

type Company = { nameKey: string | null; latitude: number | null; longitude: number | null };

/** The position of a new job, or of one that moved to another place. */
export async function positionOfJob(company: Company, locationId: number, { pin, workIsAtCompany }: { pin?: Point; workIsAtCompany?: boolean } = {}): Promise<JobPosition> {
  const village = await db.location.findUniqueOrThrow({ where: { id: locationId }, select: placeSelect });
  return pickJobPosition({ privatePerson: company.nameKey === null, pin, company, workIsAtCompany, village, district: village.district });
}

/**
 * The position of an edited job. In the same place, the employer's own pin or company point stays; in another place
 * it would be wrong.
 */
export async function positionOfEditedJob(company: Company, job: { locationId: number; geoSource: GeoSource | null }, locationId: number): Promise<JobPosition | null> {
  const keepsPoint = job.locationId === locationId && (job.geoSource === "PIN" || job.geoSource === "COMPANY");
  return keepsPoint ? null : positionOfJob(company, locationId);
}

/**
 * After the company's point changed, or a company became a private person or the other way round: moves the jobs that
 * are at the company, and rounds the exact pins of a private person. In the transaction of that change, so an exact
 * point of a private person is never left behind.
 */
export async function updateJobPositions(tx: Prisma.TransactionClient, companyId: string) {
  const company = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: { nameKey: true, ...point } });
  const jobs = await tx.job.findMany({
    where: { companyId, geoSource: { in: ["PIN", "COMPANY"] } },
    select: { id: true, ...point, geoSource: true, geoExact: true, location: { select: placeSelect } },
  });
  for (const job of jobs) {
    const pinned = job.geoSource === "PIN";
    const next = pickJobPosition({
      privatePerson: company.nameKey === null,
      pin: pinned ? job : null,
      company,
      workIsAtCompany: !pinned,
      village: job.location,
      district: job.location.district,
    });
    // A pin that was rounded once stays approximate: the exact one is gone
    const geoExact = next.geoExact && (!pinned || job.geoExact);
    if (next.latitude === job.latitude && next.longitude === job.longitude && next.geoSource === job.geoSource && geoExact === job.geoExact) continue;
    await tx.job.update({ where: { id: job.id }, data: { ...next, geoExact } });
  }
}
