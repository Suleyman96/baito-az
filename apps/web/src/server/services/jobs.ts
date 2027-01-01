import "server-only";
import { MAX_MAP_PINS, type JobDetail, type JobsMap, type JobsMapQuery, type JobsPage, type JobsQuery, type UserPosition } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { resumeRequired } from "@/lib/applications";
import { db } from "@/lib/db";
import { boundingBox, distanceKm, type BoundingBox } from "@/lib/geo";
import { getVisibleAddress } from "./company-address";
import { publicContact } from "./job-contact";
import { openCursor, sealCursor } from "./cursor";
import { getJobFlags } from "./job-flags";
import { NEWEST_FIRST, searchConditions, unavailableReason, visible } from "./job-search";
import { apiImage, jobCardSelect, toJobCard } from "./job-view";
import { readCursor, toPage } from "./pages";
import { fail, failForm, ok, type Result, type Viewer } from "./result";

// The public job endpoints. A user's position is only calculated with: never saved, logged or sent back

type CardRow = Prisma.JobGetPayload<{ select: typeof jobCardSelect }>;
type JobPoint = { latitude: number | null; longitude: number | null };

/** Straight line in kilometres; infinite for a job without a point, so it comes last and is in no radius */
function kmTo(position: UserPosition, { latitude, longitude }: JobPoint) {
  return latitude === null || longitude === null ? Infinity : distanceKm(position, { latitude, longitude });
}

function distanceMeters(position: UserPosition | null, job: JobPoint) {
  const km = position ? kmTo(position, job) : Infinity;
  return Number.isFinite(km) ? Math.round(km * 1000) : null;
}

/** The cards of these jobs with what the viewer did with them. */
async function toCards(jobs: CardRow[], viewer: Viewer | null, position: UserPosition | null) {
  const flags = await getJobFlags(viewer, jobs.map(({ id }) => id));
  return jobs.map((job) => ({ ...toJobCard(job, flags.get(job.id)!.saved), distanceMeters: distanceMeters(position, job) }));
}

/** GET /jobs */
export async function listJobs(viewer: Viewer | null, query: JobsQuery, position: UserPosition | null, now = new Date()): Promise<Result<JobsPage>> {
  if (query.sort === "distance" || query.radiusKm !== undefined) {
    return position ? listJobsNear(viewer, query, position, now) : fail("VALIDATION", { position: "positionRequired" });
  }
  const cursor = readCursor(query);
  if (!cursor.ok) return cursor;
  const after = cursor.data;

  const byStart = query.sort === "workStart";
  const conditions: Prisma.JobWhereInput[] = [await searchConditions(query, now)];
  if (byStart) conditions.push(upcoming(now));
  if (after) {
    const { createdAt: time, id } = after;
    conditions.push(
      byStart ? { OR: [{ workStart: { gt: time } }, { workStart: time, id: { gt: id } }] } : { OR: [{ createdAt: { lt: time } }, { createdAt: time, id: { lt: id } }] },
    );
  }
  const rows = await db.job.findMany({
    where: { AND: conditions },
    orderBy: byStart ? [{ workStart: "asc" }, { id: "asc" }] : NEWEST_FIRST,
    take: query.limit + 1,
    select: jobCardSelect,
  });
  const page = toPage(rows, query.limit, (job) => ({ createdAt: byStart ? job.workStart! : job.createdAt, id: job.id }), (job) => job);
  return ok({ items: await toCards(page.items, viewer, position), nextCursor: page.nextCursor });
}

const upcoming = (now: Date): Prisma.JobWhereInput => ({ employmentType: "ONE_DAY", workStart: { gt: now } });

// ---- Lists that depend on the position

/** What the order of a job depends on. The cursor holds these of the last job, so it still works when that job is gone */
type Place = JobPoint & { id: string; time: number };

/**
 * Jobs by distance or within a radius. The database finds the jobs of a rectangle by its index; the distances are
 * calculated and sorted here. Without a radius the nearest jobs are looked for in growing circles, so the first
 * pages do not read every job of the country.
 */
async function listJobsNear(viewer: Viewer | null, query: JobsQuery, position: UserPosition, now: Date): Promise<Result<JobsPage>> {
  const after = query.cursor === undefined ? null : readPlace(query.cursor);
  if (after === undefined) return fail("VALIDATION", { cursor: "invalid" });

  const { sort, limit, radiusKm } = query;
  const compare = (a: Place, b: Place) => {
    if (sort === "workStart") return a.time - b.time || compareIds(a.id, b.id);
    // Two infinite distances: neither job has a point
    const [first, second] = sort === "distance" ? [kmTo(position, a), kmTo(position, b)] : [0, 0];
    return (first === second ? 0 : first - second) || b.time - a.time || compareIds(b.id, a.id);
  };

  const matching = await searchConditions(query, now);
  let found: Place[] = [];
  for (const km of radiusKm !== undefined ? [radiusKm] : SEARCH_CIRCLES_KM) {
    if (km !== Infinity && radiusKm === undefined && after && kmTo(position, after) > km) continue;
    const jobs = await db.job.findMany({
      where: { AND: [matching, ...(sort === "workStart" ? [upcoming(now)] : []), ...(km === Infinity ? [] : [inBox(boundingBox(position, km))])] },
      select: { id: true, latitude: true, longitude: true, createdAt: true, workStart: true },
    });
    found = jobs
      .map(({ createdAt, workStart, ...job }) => ({ ...job, time: (sort === "workStart" ? workStart! : createdAt).getTime() }))
      .filter((job) => (km === Infinity || kmTo(position, job) <= km) && (!after || compare(after, job) < 0));
    // Every job outside the circle is farther away than those inside
    if (found.length > limit) break;
  }

  const page = found.sort(compare).slice(0, limit);
  // The conditions again: a job may have been closed a moment ago
  const rows = await db.job.findMany({ where: { id: { in: page.map(({ id }) => id) }, ...visible(now) }, select: jobCardSelect });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ok({
    items: await toCards(page.flatMap(({ id }) => byId.get(id) ?? []), viewer, position),
    nextCursor: found.length > limit ? sealPlace(page[page.length - 1]) : null,
  });
}

const SEARCH_CIRCLES_KM = [10, 40, 150, Infinity];

/** As the database compares ids, which are plain ASCII */
const compareIds = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const inBox = ({ minLatitude, maxLatitude, minLongitude, maxLongitude }: BoundingBox) =>
  ({ latitude: { gte: minLatitude, lte: maxLatitude }, longitude: { gte: minLongitude, lte: maxLongitude } }) satisfies Prisma.JobWhereInput;

const sealPlace = ({ id, time, latitude, longitude }: Place) => sealCursor([id, time, latitude, longitude]);

/** undefined: not one of our cursors */
function readPlace(cursor: string): Place | undefined {
  const content = openCursor(cursor);
  if (!Array.isArray(content)) return undefined;
  const [id, time, latitude, longitude] = content as [string, number, number | null, number | null];
  return { id, time, latitude, longitude };
}

// ---- Map and single job

/** GET /jobs/map: the newest jobs of a rectangle. */
export async function getJobsMap({ north, south, east, west, ...search }: JobsMapQuery, now = new Date()): Promise<Result<JobsMap>> {
  const jobs = await db.job.findMany({
    where: { AND: [await searchConditions(search, now), inBox({ minLatitude: south, maxLatitude: north, minLongitude: west, maxLongitude: east })] },
    orderBy: NEWEST_FIRST,
    take: MAX_MAP_PINS + 1,
    select: jobCardSelect,
  });
  return ok({
    items: jobs.slice(0, MAX_MAP_PINS).flatMap((job) => {
      const { id, title, employmentType, category, company, place, position, pay } = toJobCard(job, false);
      return position ? [{ id, title, employmentType, category, company, place, position, pay }] : [];
    }),
    truncated: jobs.length > MAX_MAP_PINS,
  });
}

/** GET /jobs/{id} */
export async function getJob(viewer: Viewer | null, id: string, position: UserPosition | null, now = new Date()): Promise<Result<JobDetail, "jobStarted">> {
  const job = await db.job.findFirst({
    where: { id, ...visible(now) },
    select: {
      ...jobCardSelect,
      description: true,
      requirements: true,
      contactMethod: true,
      contactPhone: true,
      company: { select: { ...jobCardSelect.company.select, phone: true, address: true, ownerId: true } },
      images: { select: { id: true }, orderBy: { position: "asc" } },
    },
  });
  if (!job) return (await unavailableReason(id, now)) === "jobStarted" ? failForm("NOT_FOUND", "jobStarted") : fail("NOT_FOUND");
  const [flags, address] = await Promise.all([getJobFlags(viewer, [id]), getVisibleAddress(viewer, job.company, id)]);
  const { saved, application } = flags.get(id)!;
  return ok({
    ...toJobCard(job, saved),
    distanceMeters: distanceMeters(position, job),
    description: job.description,
    requirements: job.requirements,
    images: job.images.map((image) => apiImage(image.id)),
    contact: publicContact(job),
    address,
    resumeRequired: resumeRequired(job.employmentType),
    myApplication: application,
  });
}
