import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { updateCompany } from "@/lib/auth/account-actions";
import { db } from "@/lib/db";
import { createJob as postJob, updateJob } from "@/lib/job-actions";
import { createEmployer, createJob, jobNow } from "./data";
import { actAs, form, redirectOf } from "./request";

type Employer = Awaited<ReturnType<typeof createEmployer>>;

const pin = { latitude: 41.627431, longitude: 46.636829, geoSource: "PIN" as const, geoExact: true };
const rounded = { latitude: 41.63, longitude: 46.64, geoExact: false };
const shop = { latitude: 41.6325, longitude: 46.6412 };
const atCompany = { ...shop, geoSource: "COMPANY" as const, geoExact: true };

const placeOf = (name: string, district: string) =>
  db.location.findFirstOrThrow({ where: { name, district: { slug: district } }, select: { id: true, latitude: true, longitude: true, district: { select: { latitude: true, longitude: true } } } });

let employer: Employer;
let car: Awaited<ReturnType<typeof placeOf>>;
/** A village without a point of its own */
let dagli: typeof car;

beforeEach(async () => {
  employer = await createEmployer();
  [car, dagli] = await Promise.all([placeOf("Car", "zaqatala"), placeOf("Dağlı", "zaqatala")]);
  await db.category.createMany({ data: { slug: "other" }, skipDuplicates: true });
  await actAs(employer);
});

async function jobForm(locationId: number) {
  const { id } = await db.category.findUniqueOrThrow({ where: { slug: "other" } });
  return form({ employmentType: "PART_TIME", title: "Bağban", description: "Bağda işləmək", categoryId: String(id), locationId: String(locationId), contactPhone: "050 123 45 67" });
}
const saveCompany = async (fields: Record<string, string>) => expect(await updateCompany(undefined, form(fields))).toMatchObject({ saved: true });
const nameOf = async ({ companyId }: Employer) => (await db.company.findUniqueOrThrow({ where: { id: companyId } })).name;
const asFields = ({ latitude, longitude }: { latitude: number; longitude: number }) => ({ latitude: String(latitude), longitude: String(longitude) });

describe("the position of a job", () => {
  it("is the centre of its village, or of the district when the village has none", async () => {
    expect(car.latitude).not.toBeNull();
    expect(dagli.latitude).toBeNull();
    await redirectOf(postJob(undefined, await jobForm(car.id)));
    const job = await db.job.findFirstOrThrow({ where: { companyId: employer.companyId } });
    expect(job).toMatchObject({ latitude: car.latitude, longitude: car.longitude, geoSource: "PLACE", geoExact: false });

    await redirectOf(updateJob(job.id, undefined, await jobForm(dagli.id)));
    expect(await jobNow(job)).toMatchObject({ latitude: dagli.district.latitude, longitude: dagli.district.longitude, geoSource: "PLACE", geoExact: false });
  });

  it("keeps the employer's own point when the job is edited, until it moves to another place", async () => {
    for (const own of [pin, atCompany]) {
      const job = await createJob(employer, { ...own, locationId: car.id });
      await redirectOf(updateJob(job.id, undefined, await jobForm(car.id)));
      expect(await jobNow(job)).toMatchObject(own);
      await redirectOf(updateJob(job.id, undefined, await jobForm(dagli.id)));
      expect(await jobNow(job)).toMatchObject({ latitude: dagli.district.latitude, geoSource: "PLACE", geoExact: false });
    }
  });
});

describe("when the company changes", () => {
  it("jobs at the company move with its point, and go to their village when it is removed", async () => {
    const name = await nameOf(employer);
    const [there, pinned, village] = await Promise.all([createJob(employer, { ...atCompany, locationId: car.id }), createJob(employer, pin), createJob(employer)]);
    const moved = { latitude: 41.6401, longitude: 46.6502 };
    await saveCompany({ companyName: name, ...asFields(moved) });
    expect(await jobNow(there)).toMatchObject({ ...moved, geoSource: "COMPANY", geoExact: true });
    await saveCompany({ companyName: name });
    expect(await jobNow(there)).toMatchObject({ latitude: car.latitude, geoSource: "PLACE", geoExact: false });
    expect(await jobNow(pinned)).toEqual(pinned);
    expect(await jobNow(village)).toEqual(village);
  });

  it("the exact points of someone who becomes a private person are rounded, and a pin stays so afterwards", async () => {
    const name = await nameOf(employer);
    const [there, pinned, closed] = await Promise.all([createJob(employer, atCompany), createJob(employer, pin), createJob(employer, { ...pin, status: "CLOSED" })]);
    await saveCompany(asFields(shop));
    expect(await jobNow(there)).toMatchObject({ ...rounded, geoSource: "COMPANY" });
    for (const job of [pinned, closed]) expect(await jobNow(job)).toMatchObject({ ...rounded, geoSource: "PIN" });

    await saveCompany({ companyName: name, ...asFields(shop) });
    expect(await jobNow(there)).toMatchObject(atCompany);
    expect(await jobNow(pinned)).toMatchObject({ ...rounded, geoSource: "PIN" });
  });
});

describe("the migration for existing jobs", () => {
  it("fills in jobs without a point, leaves own points alone and skips deleted accounts", async () => {
    const gone = await createEmployer();
    const [empty, pinned, deleted] = await Promise.all([createJob(employer, { locationId: car.id }), createJob(employer, { ...pin, locationId: car.id }), createJob(gone, { locationId: car.id })]);
    await db.user.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });
    const migration = readFileSync(new URL("../../prisma/migrations/20261224130100_job_positions/migration.sql", import.meta.url), "utf8");
    await db.$executeRawUnsafe(migration);
    expect(await jobNow(empty)).toMatchObject({ latitude: car.latitude, longitude: car.longitude, geoSource: "PLACE", geoExact: false });
    expect(await jobNow(pinned)).toEqual(pinned);
    expect(await jobNow(deleted)).toMatchObject({ latitude: null, geoSource: null });
  });
});
