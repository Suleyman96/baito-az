import "server-only";
import { matchingSlugs, professionsInGroup } from "@/config/professions";
import type { Prisma } from "@/generated/prisma/client";
import type { EmploymentType, PayPeriod } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { fold } from "@/lib/fold";
import { bakuMidnight } from "@/lib/format";
import { getRatingSummaries } from "@/lib/review-queries";
import { workersNamed } from "./text-search";

// Which job seekers the directory finds, and in which order: the one place for the website and the API

export type WorkerSearch = {
  /** Found in the name, a profession or a skill (in any language) */
  q?: string;
  professionGroup?: string;
  /** Used instead of professionGroup when both are given */
  profession?: string;
  /** Lives there or wants to work there. Values of one filter are joined with "or" */
  districts?: string[];
  types?: EmploymentType[];
  minExperience?: number;
  pay?: PayPeriod;
  /** Needs `pay`. People whose pay is by agreement always match */
  payMax?: number;
  availability?: "now" | "weekdays" | "weekends";
  sort: "relevance" | "rating";
};

/** Who can appear in the directory: visible profiles of job seekers who are not blocked. */
const listed: Prisma.WorkerProfileWhereInput = { visible: true, user: { role: "SEEKER", blockedAt: null, deletedAt: null } };

async function conditions(search: WorkerSearch, now: Date): Promise<Prisma.WorkerProfileWhereInput> {
  const { q, profession, professionGroup, districts, types, minExperience, pay, payMax, availability } = search;
  const and: Prisma.WorkerProfileWhereInput[] = [listed];
  if (q) {
    const matched = matchingSlugs(q);
    and.push({
      OR: [
        { userId: { in: await workersNamed(q) } },
        { primaryProfession: { in: matched.professions } },
        { additionalProfessions: { hasSome: matched.professions } },
        { skills: { hasSome: matched.skills } },
      ],
    });
  }
  const professions = profession ? [profession] : professionGroup ? professionsInGroup(professionGroup) : null;
  if (professions) and.push({ OR: [{ primaryProfession: { in: professions } }, { additionalProfessions: { hasSome: professions } }] });
  if (districts) and.push({ OR: [{ district: { in: districts } }, { preferredDistricts: { hasSome: districts } }] });
  if (types) and.push({ workTypes: { hasSome: types } });
  if (minExperience) and.push({ experienceYears: { gte: minExperience } });
  if (payMax) and.push({ OR: [{ expectedPay: null }, { expectedPayPeriod: pay, expectedPay: { lte: payMax } }] });
  if (availability === "weekdays") and.push({ availableWeekdays: true });
  if (availability === "weekends") and.push({ availableWeekends: true });
  if (availability === "now") and.push({ OR: [{ availableFrom: null }, { availableFrom: { lt: bakuMidnight(now, 1) } }] });
  return { AND: and };
}

/** The user ids of the profiles changed last: the start of the directory without a search, read without the rest of it. */
export async function latestWorkers(take: number) {
  const profiles = await db.workerProfile.findMany({ where: listed, orderBy: [{ updatedAt: "desc" }, { userId: "desc" }], take, select: { userId: true } });
  return profiles.map(({ userId }) => userId);
}

/** Where a job seeker is in the list: higher numbers first, then the id */
export type WorkerRank = { userId: string; rank: number[] };

export function compareRanks(a: WorkerRank, b: WorkerRank) {
  const i = a.rank.findIndex((value, index) => value !== b.rank[index]);
  if (i >= 0) return b.rank[i] - a.rank[i];
  return a.userId < b.userId ? 1 : a.userId > b.userId ? -1 : 0;
}

/**
 * Everyone who matches, in order. Only what the order needs is read, because it depends on ratings and on the text
 * searched for; the caller reads the profiles of its page.
 */
export async function rankWorkers(search: WorkerSearch, now = new Date()): Promise<WorkerRank[]> {
  const profiles = await db.workerProfile.findMany({
    where: await conditions(search, now),
    select: { userId: true, primaryProfession: true, updatedAt: true, user: { select: { name: true } } },
  });

  let score: (profile: (typeof profiles)[number]) => number[] = () => [];
  if (search.sort === "rating") {
    const ratings = await getRatingSummaries(profiles.map(({ userId }) => userId));
    score = ({ userId }) => [ratings.get(userId)?.average ?? 0, ratings.get(userId)?.count ?? 0];
  } else if (search.q) {
    // Relevance: a name or main-profession match before matches in extra professions or skills
    const needle = fold(search.q);
    const { professions } = matchingSlugs(search.q);
    score = ({ user, primaryProfession }) => [(fold(user.name).includes(needle) ? 2 : 0) + (professions.includes(primaryProfession) ? 2 : 0)];
  }
  return profiles.map((profile) => ({ userId: profile.userId, rank: [...score(profile), profile.updatedAt.getTime()] })).sort(compareRanks);
}
