import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { getDictionary } from "@/i18n/dictionaries";
import { db } from "@/lib/db";
import { getWorkerPins } from "@/lib/worker-directory";
import { parseWorkerFilters } from "@/lib/worker-filters";
import { softDeleteUser } from "@/server/services/account-deletion";
import { createSeeker } from "./data";

async function createWorker(name: string, profile: Partial<Prisma.WorkerProfileUncheckedCreateInput> = {}) {
  const { id } = await createSeeker();
  await db.user.update({ where: { id }, data: { name } });
  await db.workerProfile.create({ data: { userId: id, visible: true, primaryProfession: "waiter", district: "zaqatala", ...profile } });
  return id;
}
const pinsOf = (q: string, more: Record<string, string> = {}) => getWorkerPins(parseWorkerFilters({ q, ...more }), "az", getDictionary("az"));

describe("the map of workers", () => {
  it("has only visible people who are neither blocked nor deleted", async () => {
    const name = `Worker ${randomUUID()}`;
    const [shown, , blocked, deleted] = [await createWorker(name), await createWorker(name, { visible: false }), await createWorker(name), await createWorker(name)];
    await db.user.update({ where: { id: blocked }, data: { blockedAt: new Date() } });
    await softDeleteUser(deleted);
    const { pins, truncated } = await pinsOf(name);
    expect(pins.map(({ id }) => id)).toEqual([shown]);
    expect(truncated).toBe(false);
  });

  it("tells the profession and the centre of the village, nothing else", async () => {
    const name = `Worker ${randomUUID()}`;
    const village = await db.location.findFirstOrThrow({ where: { name: "Danaçı", latitude: { not: null }, district: { slug: "zaqatala" } } });
    const id = await createWorker(name, { locationId: village.id });
    const { pins } = await pinsOf(name);
    expect(pins).toEqual([{ id, profession: "Ofisiant", place: "Danaçı, Zaqatala", position: { latitude: village.latitude, longitude: village.longitude, approximate: true } }]);
  });

  it("uses the district's centre without a village, and the directory's filters", async () => {
    const name = `Worker ${randomUUID()}`;
    await createWorker(name);
    const district = await db.district.findUniqueOrThrow({ where: { slug: "zaqatala" } });
    expect((await pinsOf(name)).pins).toMatchObject([{ position: { latitude: district.latitude, longitude: district.longitude } }]);
    expect((await pinsOf(name, { profession: "cook" })).pins).toEqual([]);
  });
});
