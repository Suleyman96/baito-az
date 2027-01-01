import { randomUUID } from "node:crypto";
import type { JobCard, JobPin } from "@baito/contracts";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as jobRoute from "@/app/api/v1/jobs/[id]/route";
import * as mapRoute from "@/app/api/v1/jobs/map/route";
import * as jobsRoute from "@/app/api/v1/jobs/route";
import { db } from "@/lib/db";
import { parseJobFilters } from "@/lib/filters";
import { distanceKm } from "@/lib/geo";
import { searchJobs } from "@/lib/jobs";
import { callApi, tokenOf } from "./api";
import { createApplication, createEmployer, createJob, createSeeker } from "./data";

type Employer = Awaited<ReturnType<typeof createEmployer>>;
type JobData = NonNullable<Parameters<typeof createJob>[1]>;

const DAY = 24 * 60 * 60 * 1000;
const me = { latitude: 41.63, longitude: 46.64 };
const here = { "X-Position": "41.63,46.64" };
/** A pin this many kilometres north of me */
const north = (km: number) => ({ latitude: me.latitude + km / 111.195, longitude: me.longitude, geoSource: "PIN" as const, geoExact: true });

let employer: Employer;
let places: Record<string, number>;
beforeAll(async () => {
  const rows = await db.location.findMany({ where: { OR: [{ name: "Car" }, { name: "Şəki şəhəri" }, { name: "Qax şəhəri" }] }, select: { id: true, name: true } });
  places = Object.fromEntries(rows.map(({ id, name }) => [name, id]));
});
beforeEach(async () => {
  employer = await createEmployer();
});

const list = (query: string, options: object = {}) => callApi("getJobs", jobsRoute, { query, ...options });
/** Only this test's jobs: the company is a filter too */
const mine = (query = "", options: object = {}) => list(`?companyId=${employer.companyId}&${query}`, options);
const map = (query: string) => callApi("getJobsMap", mapRoute, { query });
const detail = (id: string, options: object = {}) => callApi("getJob", jobRoute, { params: { id }, ...options });
const idsOf = ({ json }: { json: { items: { id: string }[] } }) => json.items.map(({ id }) => id);
const titled = (title: string, data: JobData = {}) => createJob(employer, { title, ...data });

/** Every page of a list, checking that no page is longer than the limit */
async function allPages(query: string, limit: number, options: object = {}, between?: (page: number) => Promise<unknown>) {
  const ids: string[] = [];
  let cursor: string | null = null;
  for (let page = 1; ; page++) {
    const answer = await mine(`${query}&limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, options);
    expect(answer.status).toBe(200);
    expect(answer.json.items.length).toBeLessThanOrEqual(limit);
    ids.push(...idsOf(answer));
    cursor = answer.json.nextCursor;
    if (!cursor) return ids;
    await between?.(page);
  }
}

describe("which jobs are public", () => {
  it("only approved jobs in their listing period, in the list, on the map and by id", async () => {
    const listed = await createJob(employer, north(1));
    const hidden = await Promise.all([
      ...(["PENDING", "CLOSED", "REJECTED", "COMPLETED", "ARCHIVED"] as const).map((status) => createJob(employer, { status, ...north(1) })),
      // Its time is over, but the archive run was not here yet
      createJob(employer, { expiresAt: new Date(Date.now() - 1000), ...north(1) }),
    ]);
    expect(idsOf(await mine())).toEqual([listed.id]);
    expect(idsOf(await mine("sort=distance", { headers: here }))).toEqual([listed.id]);
    expect(idsOf(await map(`?companyId=${employer.companyId}&north=42&south=41&east=47&west=46`))).toEqual([listed.id]);
    expect((await detail(listed.id)).status).toBe(200);
    for (const { id } of hidden) expect(await detail(id)).toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("no jobs of blocked or deleted employers", async () => {
    const job = await createJob(employer, north(1));
    for (const gone of [{ blockedAt: new Date() }, { blockedAt: null, deletedAt: new Date() }]) {
      await db.user.update({ where: { id: employer.id }, data: gone });
      expect(idsOf(await mine())).toEqual([]);
      expect(idsOf(await mine("radiusKm=50", { headers: here }))).toEqual([]);
      expect(idsOf(await map(`?companyId=${employer.companyId}&north=42&south=41&east=47&west=46`))).toEqual([]);
      expect((await detail(job.id)).status).toBe(404);
    }
  });
});

describe("filters", () => {
  it("join the values of one filter with or, and different filters with and", async () => {
    const [car, sheki, qax] = await Promise.all([
      titled("car", { locationId: places["Car"], employmentType: "FULL_TIME" }),
      titled("sheki", { locationId: places["Şəki şəhəri"] }),
      titled("qax", { locationId: places["Qax şəhəri"] }),
    ]);
    const found = async (query: string) => idsOf(await mine(query)).sort();
    expect(await found("districts=zaqatala,sheki")).toEqual([car.id, sheki.id].sort());
    expect(await found("types=FULL_TIME,PART_TIME")).toEqual([car.id, sheki.id, qax.id].sort());
    expect(await found("districts=zaqatala,sheki&types=PART_TIME")).toEqual([sheki.id]);
    expect(await found(`locationId=${places["Car"]}`)).toEqual([car.id]);
    // A place of another district: nothing, not one of the two
    expect(await found(`locationId=${places["Car"]}&districts=sheki`)).toEqual([]);
    expect(await found("categories=other,sales")).toHaveLength(3);
    expect(await found("categories=nothing")).toEqual([]);
  });

  it("find jobs by pay", async () => {
    const [range, negotiable, hourly] = await Promise.all([titled("a", { salaryMin: 400, salaryMax: 600 }), titled("b"), titled("c", { salaryMin: 5.5, payPeriod: "HOUR" })]);
    expect(idsOf(await mine("payMin=500"))).toEqual([range.id]);
    expect(idsOf(await mine("payMin=700"))).toEqual([]);
    expect(idsOf(await mine("pay=HOUR&payMax=6"))).toEqual([hourly.id]);
    expect(idsOf(await mine())).toContain(negotiable.id);
  });

  it("find the same jobs as the website, also by village and by district in any language", async () => {
    const word = `söz${randomUUID().slice(0, 8)}`;
    const jobs = await Promise.all([titled(`${word} A`, { locationId: places["Şəki şəhəri"] }), titled("B", { description: `Mətn ${word}`, employmentType: "FULL_TIME" }), titled(word, { locationId: places["Car"] })]);
    const website = async (filters: Record<string, string>) => (await searchJobs(parseJobFilters(filters))).jobs.map(({ id }) => id);
    for (const [query, filters] of [
      [`q=${encodeURIComponent(word)}`, { q: word }],
      [`q=${encodeURIComponent(word)}&types=FULL_TIME`, { q: word, type: "FULL_TIME" }],
      [`q=${encodeURIComponent(word)}&districts=sheki`, { q: word, district: "sheki" }],
    ] as const) {
      const ids = idsOf(await list(`?${query}`));
      expect(ids.length).toBeGreaterThan(0);
      expect(await website(filters)).toEqual(ids);
    }
    for (const name of ["Шеки", "seki", "Sheki", "ŞƏKİ"]) expect(idsOf(await mine(`q=${encodeURIComponent(name)}`))).toEqual([jobs[0].id]);
    expect(idsOf(await mine("q=Car"))).toEqual([jobs[2].id]);
  });

  it("find a text however it is typed, and take % and _ as they are", async () => {
    const code = randomUUID().slice(0, 8);
    const job = await titled(`FƏHLƏ və İşçi ${code}`, { description: "Bağda 50% ödənişli gündəlik iş, çay var" });
    for (const q of ["fehle", "Fəhlə", "FEHLE VE ISCI", "ishchi", "işçi", "bagda", "gundelik is", "50% od", code]) {
      expect([q, idsOf(await list(`?q=${encodeURIComponent(q)}`)).includes(job.id)]).toEqual([q, true]);
      expect([q, (await searchJobs(parseJobFilters({ q: `${q}` }))).total > 0]).toEqual([q, true]);
    }
    for (const q of [`f_hle ve isci ${code}`, `%${code}`]) expect(idsOf(await list(`?q=${encodeURIComponent(q)}`))).toEqual([]);
  });

  it("refuse values they do not know", async () => {
    for (const query of ["?types=NIGHT", "?limit=51", "?limit=0", "?payMin=abc", "?sort=best", "?radiusKm=101", "?cursor=abc", `?cursor=${"x".repeat(501)}`]) {
      expect(await list(query, { headers: here })).toMatchObject({ status: 422, code: "VALIDATION" });
    }
  });
});

describe("sorting and pages", () => {
  /** Several jobs at the same moment and at the same point, which only the id can put in order */
  async function manyJobs(count: number) {
    const now = Date.now();
    return Promise.all(
      Array.from({ length: count }, (_, i) =>
        titled(`job ${i}`, {
          createdAt: new Date(now - Math.floor(i / 3) * 60_000),
          employmentType: "ONE_DAY",
          workStart: new Date(now + (1 + (i % 4)) * DAY),
          // The last three have no point; the others are 2 to 200 km away
          ...(i < count - 3 ? north([2, 2, 12, 30, 30, 90, 200][i % 7]) : {}),
        }),
      ),
    );
  }

  it.each(["", "sort=distance", "sort=workStart", "sort=recent&radiusKm=50", "sort=distance&radiusKm=100", "sort=workStart&radiusKm=50"])("%s: every job once, in the order of one long page", async (query) => {
    const jobs = await manyJobs(17);
    const whole = idsOf(await mine(`${query}&limit=50`, { headers: here }));
    expect(new Set(whole).size).toBe(whole.length);
    if (!query.includes("radiusKm")) expect(whole).toHaveLength(jobs.length);
    for (const limit of [1, 2, 5]) expect(await allPages(query, limit, { headers: here })).toEqual(whole);
  });

  it.each(["", "sort=distance"])("%s: jobs that come and go between two pages neither repeat nor hide others", async (query) => {
    await manyJobs(12);
    const before = idsOf(await mine(`${query}&limit=50`, { headers: here }));
    const seen = await allPages(query, 4, { headers: here }, async (page) => {
      if (page > 1) return;
      // The last job of the first page is what the cursor names
      await db.job.delete({ where: { id: before[3] } });
      await db.job.update({ where: { id: before[0] }, data: { status: "CLOSED" } });
      await titled("new", { ...north(0.5) });
    });
    expect(seen).toEqual(before);
  });

  it("recent: newest first; workStart: one-day jobs that have not started, soonest first", async () => {
    const oneDay = (days: number) => ({ employmentType: "ONE_DAY" as const, workStart: new Date(Date.now() + days * DAY) });
    const [old, fresh, later, soon] = await Promise.all([
      titled("old", { createdAt: new Date(Date.now() - DAY) }),
      titled("new"),
      titled("later", { ...oneDay(5), createdAt: new Date(Date.now() - 2 * DAY) }),
      titled("soon", { ...oneDay(1), createdAt: new Date(Date.now() - 3 * DAY) }),
      titled("started", { ...oneDay(-1), createdAt: new Date(Date.now() - 4 * DAY) }),
    ]);
    expect(idsOf(await mine()).slice(0, 4)).toEqual([fresh.id, old.id, later.id, soon.id]);
    expect(idsOf(await mine("sort=workStart"))).toEqual([soon.id, later.id]);
  });
});

describe("distance", () => {
  it("is a straight line in metres, nearest first, and jobs without a point come last", async () => {
    const [far, near, nowhere] = await Promise.all([titled("far", north(20)), titled("near", north(1.5)), titled("nowhere")]);
    const { json, cache } = await mine("sort=distance", { headers: here });
    expect(json.items.map((job: JobCard) => job.id)).toEqual([near.id, far.id, nowhere.id]);
    expect(json.items[0].distanceMeters).toBeGreaterThan(1490);
    expect(json.items[0].distanceMeters).toBeLessThan(1510);
    expect(json.items[2]).toMatchObject({ distanceMeters: null, position: null });
    expect(cache).toBe("no-store");
    expect(idsOf(await mine("radiusKm=5", { headers: here }))).toEqual([near.id]);
    expect((await detail(near.id, { headers: here })).json.distanceMeters).toBe(json.items[0].distanceMeters);
    // The corner of the rectangle around the circle is outside the radius
    const corner = await titled("corner", { latitude: me.latitude + 0.04, longitude: me.longitude + 0.055, geoSource: "PIN", geoExact: true });
    expect(distanceKm(me, { latitude: corner.latitude!, longitude: corner.longitude! })).toBeGreaterThan(5);
    expect(idsOf(await mine("radiusKm=5", { headers: here }))).toEqual([near.id]);
  });

  it("is unknown without the position, and cannot be sorted or limited by", async () => {
    const job = await titled("job", north(1));
    expect((await mine()).json.items[0].distanceMeters).toBeNull();
    expect((await detail(job.id)).json.distanceMeters).toBeNull();
    for (const query of ["sort=distance", "radiusKm=5"]) expect(await mine(query)).toMatchObject({ status: 422, fields: { position: "positionRequired" } });
    for (const wrong of ["", "north", "95,46", "41.6;46.6"]) expect(await mine("", { headers: { "X-Position": wrong } })).toMatchObject({ status: 422, fields: { position: "locationInvalid" } });
  });

  it("does not show in the cursor, which ends up in server logs", async () => {
    const jobs = await Promise.all([1, 2, 3].map((km) => titled(`${km}`, north(km))));
    const { json } = await mine("sort=distance&limit=1", { headers: here });
    const content = Buffer.from(json.nextCursor, "base64url").toString("latin1");
    for (const { id } of jobs) expect(content).not.toContain(id);
    expect(content).not.toContain("41.6");
    // A cursor of another list is not read as one
    const recent = await mine("limit=1");
    expect(await mine(`sort=distance&cursor=${recent.json.nextCursor}`, { headers: here })).toMatchObject({ status: 422, fields: { cursor: "invalid" } });
  });
});

describe("the map", () => {
  const box = "north=41.7&south=41.6&east=46.7&west=46.6";
  const mineOn = (bounds: string) => map(`?companyId=${employer.companyId}&${bounds}`);

  it("shows the jobs inside its bounds, edges included, with the filters of the list", async () => {
    const at = (latitude: number, longitude: number, data: JobData = {}) => titled("pin", { latitude, longitude, geoSource: "PIN", geoExact: true, ...data });
    const [inside, edge, full] = await Promise.all([at(41.65, 46.65), at(41.7, 46.6), at(41.61, 46.61, { employmentType: "FULL_TIME" }), at(41.71, 46.65), at(41.65, 46.59), titled("nowhere")]);
    const { json, cache } = await mineOn(box);
    expect(json.items.map((pin: JobPin) => pin.id).sort()).toEqual([inside.id, edge.id, full.id].sort());
    expect(json.truncated).toBe(false);
    expect(cache).toBe("private, max-age=60");
    expect(idsOf(await mineOn(`${box}&types=FULL_TIME`))).toEqual([full.id]);
  });

  it("names the place and the employer, never the street, and marks what is not exact", async () => {
    const position = { latitude: 41.65, longitude: 46.65, geoSource: "PIN", geoExact: true } as const;
    const [exact, village] = await Promise.all([titled("exact", position), titled("village", { ...position, geoSource: "PLACE", geoExact: false })]);
    const { json } = await mineOn(box);
    const pinOf = (id: string) => json.items.find((pin: JobPin) => pin.id === id);
    expect(Object.keys(pinOf(exact.id)).sort()).toEqual(["category", "company", "employmentType", "id", "pay", "place", "position", "title"]);
    expect(pinOf(exact.id)).toMatchObject({ company: { name: expect.any(String), isPrivatePerson: false }, place: { name: expect.any(String), district: expect.any(String) }, position: { approximate: false } });
    expect(pinOf(village.id).position.approximate).toBe(true);
  });

  it("shows at most 300 pins and says that there are more", async () => {
    const { categoryId, locationId } = await createJob(employer);
    const row = { description: "Many", employmentType: "PART_TIME" as const, status: "ACTIVE" as const, publishedAt: new Date(), expiresAt: new Date(Date.now() + DAY), companyId: employer.companyId, categoryId, locationId };
    await db.job.createMany({ data: Array.from({ length: 301 }, (_, i) => ({ ...row, title: `Pin ${i}`, latitude: 41.65, longitude: 46.65, geoSource: "PIN" as const, geoExact: true })) });
    const { json } = await mineOn(box);
    expect(json.items).toHaveLength(300);
    expect(json.truncated).toBe(true);
  });

  it("refuses bounds that are missing, swapped or outside the world", async () => {
    for (const bounds of ["", "north=41&south=42&east=47&west=46", "north=42&south=41&east=46&west=47", "north=91&south=41&east=47&west=46", "north=&south=41&east=47&west=46"]) {
      expect(await map(`?${bounds}`)).toMatchObject({ status: 422, code: "VALIDATION" });
    }
  });
});

describe("a private person's job", () => {
  it("is approximate everywhere and never has the street address", async () => {
    const person = await createEmployer({ privatePerson: true });
    await db.company.update({ where: { id: person.companyId }, data: { address: "Gizli küçə 5" } });
    const job = await createJob(person, { latitude: 41.63, longitude: 46.64, geoSource: "PIN", geoExact: false });
    const position = { latitude: 41.63, longitude: 46.64, approximate: true };
    const answers = await Promise.all([
      list(`?companyId=${person.companyId}`, { headers: here }),
      map(`?companyId=${person.companyId}&north=42&south=41&east=47&west=46`),
      detail(job.id, { headers: here }),
      detail(job.id, { token: await tokenOf(await createSeeker()) }),
    ]);
    for (const { json } of answers) {
      expect((json.items?.[0] ?? json).position).toEqual(position);
      expect(JSON.stringify(json)).not.toContain("Gizli");
    }
    expect(answers[2].json).toMatchObject({ address: null, company: { isPrivatePerson: true } });

    // The one they accepted needs it to get there
    const seeker = await createSeeker();
    await createApplication(job, seeker, { status: "ACCEPTED" });
    expect((await detail(job.id, { token: await tokenOf(seeker) })).json.address).toBe("Gizli küçə 5");
  });
});

describe("a single job", () => {
  it("has its details, the company's phone when it has none, and the company's address", async () => {
    await db.company.update({ where: { id: employer.companyId }, data: { phone: "+994500000009", address: "Nizami 1" } });
    const [own, without] = await Promise.all([titled("own", { contactPhone: "+994501234567", employmentType: "FULL_TIME", requirements: "Təcrübə" }), titled("without")]);
    expect((await detail(own.id)).json).toMatchObject({ contact: { method: "PHONE", phone: "+994501234567" }, address: "Nizami 1", resumeRequired: true, requirements: "Təcrübə", saved: false, myApplication: null });
    expect((await detail(without.id)).json).toMatchObject({ contact: { method: "PHONE", phone: "+994500000009" }, resumeRequired: false });
    for (const id of ["nothing", "a\0b"]) expect((await detail(id)).status).toBe(404);
  });

  it("and the list show only the viewer's own saved mark and application", async () => {
    const [job, seeker, other] = [await titled("job"), await createSeeker(), await createSeeker()];
    await db.savedJob.create({ data: { userId: seeker.id, jobId: job.id } });
    const application = await createApplication(job, seeker);
    const [token, otherToken] = await Promise.all([tokenOf(seeker), tokenOf(other)]);
    expect((await detail(job.id, { token })).json).toMatchObject({ saved: true, myApplication: { id: application.id, status: "NEW" } });
    expect((await mine("", { token })).json.items[0].saved).toBe(true);
    for (const options of [{ token: otherToken }, {}]) {
      expect((await detail(job.id, options)).json).toMatchObject({ saved: false, myApplication: null });
      expect((await mine("", options)).json.items[0].saved).toBe(false);
    }
    // A login that ended is told, instead of answering as for a visitor
    expect((await mine("", { token: "ended" })).status).toBe(401);
  });
});
