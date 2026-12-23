import "server-only";
import { workerDetailSchema, workersPageSchema, type WorkerDetail, type WorkersPage, type WorkersQuery } from "@baito/contracts";
import { z } from "zod";
import { getWorkerProfile } from "@/lib/review-queries";
import { presentLinks } from "@/lib/social-links";
import { getDirectoryProfiles, getPublicWorkerProfile, getTrust } from "@/lib/worker-directory";
import { apiImage } from "./job-view";
import { profileShape } from "./profile-view";
import { fail, ok, type Result, type Viewer } from "./result";
import { getNewestReviewsAbout } from "./reviews";
import { compareRanks, rankWorkers, type WorkerRank } from "./worker-search";

// The public pages of job seekers. No contact details anywhere: the queries do not read them.
// Answers are parsed with the contract, because some columns are plain text where it has a fixed list

const cursorSchema = z.object({ userId: z.string(), rank: z.array(z.number()).max(3) });

const encodeCursor = (last: WorkerRank) => Buffer.from(JSON.stringify(last)).toString("base64url");
function decodeCursor(cursor: string): WorkerRank | undefined {
  try {
    return cursorSchema.safeParse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))).data;
  } catch {
    return undefined;
  }
}

/** GET /workers: job seekers who show their profile. */
export async function listWorkers({ limit, cursor, ...search }: WorkersQuery, now = new Date()): Promise<Result<WorkersPage>> {
  const after = cursor === undefined ? null : decodeCursor(cursor);
  if (after === undefined) return fail("VALIDATION", { cursor: "invalid" });

  const found = await rankWorkers(search, now);
  // A cursor of a list in another order has other numbers
  if (after && found[0] && found[0].rank.length !== after.rank.length) return fail("VALIDATION", { cursor: "invalid" });
  const rest = after ? found.filter((worker) => compareRanks(after, worker) < 0) : found;
  const page = rest.slice(0, limit);
  const profiles = await getDirectoryProfiles(page.map(({ userId }) => userId));
  return ok(
    workersPageSchema.parse({
      items: profiles.map(({ user, rating, completedJobs, ...profile }) => ({
        ...profile,
        ...profileShape(profile),
        id: user.id,
        name: user.name,
        avatar: user.avatarId ? apiImage(user.avatarId) : null,
        rating,
        completedJobs,
      })),
      nextCursor: rest.length > limit ? encodeCursor(page[page.length - 1]) : null,
    }),
  );
}

/** GET /workers/{id}: the page also exists for someone who hides their work profile, with their rating and reviews. */
export async function getWorker(viewer: Pick<Viewer, "id"> | null, id: string): Promise<Result<WorkerDetail>> {
  const person = await getWorkerProfile(id);
  if (!person) return fail("NOT_FOUND");
  const [profile, trust, reviews] = await Promise.all([getPublicWorkerProfile(id, viewer?.id ?? null), getTrust(id), getNewestReviewsAbout(id)]);
  return ok(
    workerDetailSchema.parse({
      id,
      name: person.name,
      avatar: person.avatarId ? apiImage(person.avatarId) : null,
      memberSince: person.createdAt.toISOString(),
      ...trust,
      profile: profile && { ...profile, ...profileShape(profile) },
      socialLinks: profile ? presentLinks(profile.social) : [],
      reviews,
    }),
  );
}
