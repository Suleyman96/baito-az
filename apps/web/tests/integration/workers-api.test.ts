import type { Prisma } from "@/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import * as workerRoute from "@/app/api/v1/workers/[id]/route";
import * as workersRoute from "@/app/api/v1/workers/route";
import { getAdminUsers } from "@/lib/admin";
import { db } from "@/lib/db";
import { searchWorkers } from "@/lib/worker-directory";
import { parseWorkerFilters } from "@/lib/worker-filters";
import { softDeleteUser } from "@/server/services/account-deletion";
import { callApi, tokenOf } from "./api";
import { createEmployer, createJob, createSeeker } from "./data";

/** A listed job seeker whose name nobody else has */
async function createWorker(name: string, profile: Partial<Prisma.WorkerProfileUncheckedCreateInput> = {}) {
  const seeker = await createSeeker();
  await db.user.update({ where: { id: seeker.id }, data: { name, phone: `+99455${Math.floor(1_000_000 + Math.random() * 8_999_999)}`, instagram: "test.person" } });
  await db.workerProfile.create({ data: { userId: seeker.id, visible: true, primaryProfession: "waiter", district: "zaqatala", ...profile } });
  return { ...seeker, name };
}
const uniqueName = () => `Worker ${randomUUID()}`;
const list = async (query: Record<string, string>) => callApi("getWorkers", workersRoute, { query: `?${new URLSearchParams(query)}` });
const ids = async (query: Record<string, string>) => (await list(query)).json.items.map(({ id }: { id: string }) => id);
const detail = async (id: string, viewer?: { id: string }) => callApi("getWorker", workerRoute, { params: { id }, token: viewer && (await tokenOf(viewer)) });

async function review(subject: { id: string }, rating: number) {
  const author = await createEmployer();
  const job = await createJob(author, { status: "COMPLETED" });
  await db.review.create({ data: { jobId: job.id, authorId: author.id, subjectId: subject.id, rating, comment: "Good" } });
  return author;
}

describe("GET /workers", () => {
  it("lists only visible profiles of people who are neither blocked nor deleted", async () => {
    const name = uniqueName();
    const [shown, , blocked, deleted] = [await createWorker(name), await createWorker(name, { visible: false }), await createWorker(name), await createWorker(name)];
    await db.user.update({ where: { id: blocked.id }, data: { blockedAt: new Date() } });
    await softDeleteUser(deleted.id);
    expect(await ids({ q: name })).toEqual([shown.id]);
  });

  it("has no contact details in the list or on the page", async () => {
    const worker = await createWorker(uniqueName());
    const { phone, email } = await db.user.findUniqueOrThrow({ where: { id: worker.id } });
    const answers = [await list({ q: worker.name }), await detail(worker.id)];
    for (const { json } of answers) {
      expect(JSON.stringify(json)).not.toContain(phone);
      expect(JSON.stringify(json)).not.toContain(email);
    }
    expect(JSON.stringify(answers[0].json)).not.toContain("instagram");
  });

  it("pages through everyone once, in both orders", async () => {
    const name = uniqueName();
    const workers = [];
    for (let i = 0; i < 5; i++) workers.push(await createWorker(name));
    await review(workers[1], 5);
    await review(workers[3], 3);
    for (const sort of ["relevance", "rating"]) {
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const { json } = await list({ q: name, sort, limit: "2", ...(cursor && { cursor }) });
        seen.push(...json.items.map(({ id }: { id: string }) => id));
        cursor = json.nextCursor;
      } while (cursor);
      expect(seen).toHaveLength(5);
      expect(new Set(seen).size).toBe(5);
      if (sort === "rating") expect(seen.slice(0, 2)).toEqual([workers[1].id, workers[3].id]);
    }
    expect(await list({ q: name, cursor: "nonsense" })).toMatchObject({ status: 422 });
    const { json } = await list({ q: name, limit: "2" });
    expect(await list({ q: name, sort: "rating", cursor: json.nextCursor })).toMatchObject({ status: 422 });
  });

  it("filters like the website", async () => {
    const name = uniqueName();
    const monday = await createWorker(name, { availableDays: ["MON"], availableWeekdays: true, workTypes: ["ONE_DAY"], experienceYears: 5, expectedPay: 50, expectedPayPeriod: "DAY" });
    const weekend = await createWorker(name, { availableDays: ["SUN"], availableWeekdays: false, availableWeekends: true, workTypes: ["FULL_TIME"], district: "sheki", preferredDistricts: ["qax"], availableFrom: new Date(Date.now() + 9 * 864e5) });
    const cases: [Record<string, string>, Record<string, string>, string[]][] = [
      [{ availability: "weekdays" }, { avail: "weekdays" }, [monday.id]],
      [{ availability: "weekends" }, { avail: "weekends" }, [weekend.id]],
      [{ availability: "now" }, { avail: "now" }, [monday.id]],
      [{ districts: "qax" }, { district: "qax" }, [weekend.id]],
      [{ types: "ONE_DAY" }, { type: "ONE_DAY" }, [monday.id]],
      [{ minExperience: "3" }, { exp: "3" }, [monday.id]],
      [{ profession: "waiter" }, { profession: "waiter" }, [weekend.id, monday.id]],
      [{ pay: "DAY", payMax: "40" }, { pay: "DAY", payMax: "40" }, [weekend.id]],
    ];
    for (const [api, website, expected] of cases) {
      expect(await ids({ q: name, ...api }), JSON.stringify(api)).toEqual(expected);
      const { workers, total } = await searchWorkers(parseWorkerFilters({ q: name, ...website }));
      expect(workers.map(({ user }) => user.id), JSON.stringify(website)).toEqual(expected);
      expect(total).toBe(expected.length);
    }
  });

  it("finds a name and a profession however they are typed, the same as the website and the admin", async () => {
    const code = uniqueName();
    const worker = await createWorker(`${code} Gülşən Əlizadə`);
    for (const q of [`${code} gulsen elizade`, `${code} GÜLŞƏN`, `${code} Gulshen`]) {
      expect([q, await ids({ q })]).toEqual([q, [worker.id]]);
      expect([q, (await getAdminUsers({ q, role: undefined })).map(({ id }) => id)]).toEqual([q, [worker.id]]);
    }
    expect(await ids({ q: `${code} g_lsen` })).toEqual([]);
  });
});

describe("GET /workers/{id}", () => {
  it("shows a hidden profile and its links only to its owner, but the reviews to everyone", async () => {
    const worker = await createWorker(uniqueName(), { visible: false });
    await review(worker, 4);
    for (const viewer of [undefined, await createEmployer()]) {
      expect((await detail(worker.id, viewer)).json).toMatchObject({ profile: null, socialLinks: [], rating: { average: 4, count: 1 }, reviews: [{ rating: 4 }] });
    }
    const own = (await detail(worker.id, worker)).json;
    expect(own.profile).toMatchObject({ primaryProfession: "waiter" });
    expect(own.socialLinks).toHaveLength(1);
  });

  it("answers 404 for employers, blocked and deleted people", async () => {
    const [employer, blocked, deleted] = [await createEmployer(), await createWorker(uniqueName()), await createWorker(uniqueName())];
    await db.user.update({ where: { id: blocked.id }, data: { blockedAt: new Date() } });
    await softDeleteUser(deleted.id);
    for (const { id } of [employer, blocked, deleted]) expect(await detail(id)).toMatchObject({ status: 404 });
  });
});
