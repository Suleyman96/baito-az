import "server-only";
import { MAX_WORKER_PINS, type WorkersMap, type WorkersMapQuery } from "@baito/contracts";
import { db } from "@/lib/db";
import { ok, type Result } from "./result";
import { rankWorkers, type WorkerSearch } from "./worker-search";

/**
 * The people whom the directory finds, for the map: profession and place only. The point is the centre of their village
 * or town, else of their district; a profile has no address. Whoever lives in a place without a known centre is left out.
 */
export async function findWorkerPins(search: WorkerSearch): Promise<WorkersMap> {
  const found = await rankWorkers(search);
  const userIds = found.slice(0, MAX_WORKER_PINS).map(({ userId }) => userId);
  const point = { latitude: true, longitude: true } as const;
  const [profiles, districts] = await Promise.all([
    db.workerProfile.findMany({
      where: { userId: { in: userIds }, visible: true },
      select: { userId: true, primaryProfession: true, district: true, locationId: true, location: { select: { name: true, ...point } } },
    }),
    db.district.findMany({ select: { slug: true, ...point } }),
  ]);
  const byUser = new Map(profiles.map((profile) => [profile.userId, profile]));
  const centres = new Map(districts.map((district) => [district.slug, district]));
  const items = userIds.flatMap((id) => {
    const profile = byUser.get(id);
    if (!profile) return [];
    const { primaryProfession, district, locationId, location } = profile;
    const centre = location?.latitude != null ? location : centres.get(district);
    if (centre?.latitude == null || centre.longitude === null) return [];
    return [
      {
        id,
        profession: primaryProfession,
        place: { district, locationId, name: location?.name ?? null },
        position: { latitude: centre.latitude, longitude: centre.longitude, approximate: true },
      },
    ];
  });
  return { items, truncated: found.length > MAX_WORKER_PINS };
}

/** GET /workers/map */
export const getWorkersMap = async (query: WorkersMapQuery): Promise<Result<WorkersMap>> => ok(await findWorkerPins(query));
