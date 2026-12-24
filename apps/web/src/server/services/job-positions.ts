import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { GeoSource } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { pickJobPosition, type JobPosition, type Point } from "@/lib/geo";

// Where jobs are on the map. The rules are in pickJobPosition (src/lib/geo.ts); here they get their data

const point = { latitude: true, longitude: true } as const;
const placeSelect = { ...point, district: { select: point } } as const satisfies Prisma.LocationSelect;

type Company = { nameKey: string | null; latitude: number | null; longitude: number | null };

/** Where the employer says the work is. Neither: somewhere in the job's village or town. */
export type Workplace = { pin?: Point; workIsAtCompany?: boolean };
type SavedPosition = { locationId: number; latitude: number | null; longitude: number | null; geoSource: GeoSource | null };

/** The position of a new job, or of one that moved to another place. */
export async function positionOfJob(company: Company, locationId: number, { pin, workIsAtCompany }: Workplace = {}): Promise<JobPosition> {
  const village = await db.location.findUniqueOrThrow({ where: { id: locationId }, select: placeSelect });
  return pickJobPosition({ privatePerson: company.nameKey === null, pin, company, workIsAtCompany, village, district: village.district });
}

// The form sends 6 decimals, about 10 cm
const samePoint = (job: SavedPosition, pin: Point) => Math.abs((job.latitude ?? NaN) - pin.latitude) < 1e-6 && Math.abs((job.longitude ?? NaN) - pin.longitude) < 1e-6;

/** The employer moved the job to another village but sent the pin of the old one, for example before the page's scripts had loaded. */
export const isOldPin = (job: SavedPosition, locationId: number, { pin }: Workplace) => pin !== undefined && job.geoSource === "PIN" && job.locationId !== locationId && samePoint(job, pin);

/**
 * The position of an edited job; null: it stays as it is. Without a choice of the employer (`workplace`), their own pin
 * or company point stays in the same place; in another place it would be wrong.
 */
export async function positionOfEditedJob(company: Company, job: SavedPosition, locationId: number, workplace?: Workplace): Promise<JobPosition | null> {
  if (workplace) {
    // A pin that was not moved stays, and so does its "≈": it may have been rounded for a private person before
    const unmoved = workplace.pin && job.geoSource === "PIN" && job.locationId === locationId && samePoint(job, workplace.pin);
    return unmoved ? null : positionOfJob(company, locationId, workplace);
  }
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
