import "server-only";
import { connection } from "next/server";
import { professionName } from "@/config/professions";
import type { Prisma } from "@/generated/prisma/client";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { db } from "@/lib/db";
import { workerPlace } from "@/lib/format";
import { MAX_WORKER_PINS, type WorkerPin } from "@/lib/map/workers";
import { socialSelect } from "@/lib/social-links";
import type { WorkerFilters } from "@/lib/worker-filters";
import { latestWorkers, rankWorkers } from "@/server/services/worker-search";

export const DIRECTORY_PAGE_SIZE = 12;

/**
 * Everything a public profile may show. Deliberately no email, phone or password fields:
 * they are never read, so they cannot leak into a page or a response.
 */
const publicProfile = {
  id: true,
  ageRange: true,
  bio: true,
  primaryProfession: true,
  additionalProfessions: true,
  skills: true,
  experienceYears: true,
  workHistory: true,
  certificates: true,
  district: true,
  locationId: true,
  location: { select: { name: true } },
  preferredDistricts: true,
  maxCommuteKm: true,
  willingToRelocate: true,
  workTypes: true,
  availableFrom: true,
  availableWeekdays: true,
  availableWeekends: true,
  availableDays: true,
  expectedPay: true,
  expectedPayPeriod: true,
  workplace: true,
  visible: true,
  updatedAt: true,
  portfolio: { select: { id: true }, orderBy: { position: "asc" } },
  user: { select: { id: true, name: true, avatarId: true, createdAt: true } },
} as const satisfies Prisma.WorkerProfileSelect;

/** Ratings and completed jobs for several users at once. */
async function trustFor(userIds: string[]) {
  const [ratings, completed] = await Promise.all([
    db.review.groupBy({ by: ["subjectId"], where: { subjectId: { in: userIds } }, _avg: { rating: true }, _count: true }),
    db.application.groupBy({ by: ["userId"], where: { userId: { in: userIds }, status: "ACCEPTED", job: { status: "COMPLETED" } }, _count: true }),
  ]);
  const rating = new Map(ratings.map((r) => [r.subjectId, { average: r._avg.rating === null ? null : Math.round(r._avg.rating * 10) / 10, count: r._count }]));
  const done = new Map(completed.map((c) => [c.userId, c._count]));
  return (id: string) => ({ rating: rating.get(id) ?? { average: null, count: 0 }, completedJobs: done.get(id) ?? 0 });
}

/** Rating and completed jobs of one job seeker, also when their profile is hidden. */
export const getTrust = async (userId: string) => (await trustFor([userId]))(userId);

/** The public profiles of these job seekers, in this order. One that was hidden a moment ago is left out. */
export async function getDirectoryProfiles(userIds: string[]) {
  const [profiles, trust] = await Promise.all([
    db.workerProfile.findMany({ where: { userId: { in: userIds }, visible: true }, select: publicProfile }),
    trustFor(userIds),
  ]);
  const byUser = new Map(profiles.map((profile) => [profile.user.id, { ...profile, ...trust(profile.user.id) }]));
  return userIds.flatMap((id) => byUser.get(id) ?? []);
}

/** The first people of the directory, for an employer's home page. */
export const getLatestWorkers = async (count: number) => getDirectoryProfiles(await latestWorkers(count));

/** Everyone whom the website's filters find, in order. */
async function findWorkers({ group, district, type, exp, avail, q, profession, pay, payMax, sort }: WorkerFilters) {
  // Availability "now" depends on today's date, so this always runs per request
  await connection();
  return rankWorkers({
    q,
    profession,
    pay,
    payMax,
    sort,
    professionGroup: group,
    districts: district && [district],
    types: type && [type],
    minExperience: exp,
    availability: avail,
  });
}

/** The website's directory, by page number. The API's list (services/workers.ts) finds the same people. */
export async function searchWorkers(filters: WorkerFilters) {
  const found = await findWorkers(filters);
  const { page } = filters;
  const start = (page - 1) * DIRECTORY_PAGE_SIZE;
  return {
    workers: await getDirectoryProfiles(found.slice(start, start + DIRECTORY_PAGE_SIZE).map(({ userId }) => userId)),
    total: found.length,
    pageCount: Math.max(1, Math.ceil(found.length / DIRECTORY_PAGE_SIZE)),
  };
}

/**
 * The same people for the map: profession and place only. The point is the centre of their village or town, else of
 * their district; a profile has no address. Whoever lives in a place without a known centre is left out.
 */
export async function getWorkerPins(filters: WorkerFilters, lang: Locale, dict: Dictionary): Promise<{ pins: WorkerPin[]; truncated: boolean }> {
  const found = await findWorkers(filters);
  const userIds = found.slice(0, MAX_WORKER_PINS).map(({ userId }) => userId);
  const point = { latitude: true, longitude: true } as const;
  const [profiles, districts] = await Promise.all([
    db.workerProfile.findMany({
      where: { userId: { in: userIds }, visible: true },
      select: { userId: true, primaryProfession: true, district: true, location: { select: { name: true, ...point } } },
    }),
    db.district.findMany({ select: { slug: true, ...point } }),
  ]);
  const byUser = new Map(profiles.map((profile) => [profile.userId, profile]));
  const centres = new Map(districts.map((district) => [district.slug, district]));
  const pins = userIds.flatMap((id): WorkerPin[] => {
    const profile = byUser.get(id);
    if (!profile) return [];
    const { primaryProfession, district, location } = profile;
    const centre = location?.latitude != null ? location : centres.get(district);
    if (centre?.latitude == null || centre.longitude === null) return [];
    return [
      {
        id,
        profession: professionName(primaryProfession, lang),
        place: workerPlace({ district, location }, dict),
        position: { latitude: centre.latitude, longitude: centre.longitude, approximate: true },
      },
    ];
  });
  return { pins, truncated: found.length > MAX_WORKER_PINS };
}

/** A work profile for its public page: shown when visible, or to its owner. Null when there is none to show. */
export async function getPublicWorkerProfile(userId: string, viewerId: string | null) {
  const profile = await db.workerProfile.findFirst({
    where: { userId, user: { role: "SEEKER", blockedAt: null, deletedAt: null }, ...(viewerId === userId ? {} : { visible: true }) },
    select: publicProfile,
  });
  if (!profile) return null;
  // Social links are public only on a profile page that is itself shown (never in the directory list)
  const [trust, social] = await Promise.all([trustFor([userId]), db.user.findUniqueOrThrow({ where: { id: userId }, select: socialSelect })]);
  return { ...profile, ...trust(userId), social };
}

/** The owner's own profile for the edit form (no public/private split needed: it is their data). */
/** Whether employers can find the job seeker: no work profile yet, a hidden one, or one that is shown */
export async function getOwnProfileState(userId: string): Promise<"missing" | "hidden" | "visible"> {
  const profile = await db.workerProfile.findUnique({ where: { userId }, select: { visible: true } });
  if (!profile) return "missing";
  return profile.visible ? "visible" : "hidden";
}

export function getOwnWorkerProfile(userId: string) {
  return db.workerProfile.findUnique({
    where: { userId },
    include: { portfolio: { select: { id: true }, orderBy: { position: "asc" } } },
  });
}
