import { beforeEach, describe, expect, it } from "vitest";
import * as jobsRoute from "@/app/api/v1/me/jobs/route";
import * as jobRoute from "@/app/api/v1/me/jobs/[id]/route";
import * as closeRoute from "@/app/api/v1/me/jobs/[id]/close/route";
import * as completeRoute from "@/app/api/v1/me/jobs/[id]/complete/route";
import * as reactivateRoute from "@/app/api/v1/me/jobs/[id]/reactivate/route";
import * as reopenRoute from "@/app/api/v1/me/jobs/[id]/reopen/route";
import * as meRoute from "@/app/api/v1/me/route";
import { db } from "@/lib/db";
import { bakuDate } from "@/lib/job-expiry";
import { LIMITS, limitKey } from "@/server/services/rate-limit";
import { callApi, tokenOf } from "./api";
import { categoryAndPlace, createApplication, createEmployer, createJob, createSeeker, jobNow } from "./data";
import { afterResponse } from "./request";
import { isStored, PHOTO, phonePhoto, uploaded } from "./upload";

type User = { id: string };
type Call = Parameters<typeof callApi>[2];
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);

const call = async (user: User, key: Parameters<typeof callApi>[0], routes: Parameters<typeof callApi>[1], rest: Call = {}) => callApi(key, routes, { token: await tokenOf(user), ...rest });
const list = (user: User, query = "") => call(user, "getOwnJobs", jobsRoute, { query });
const one = (user: User, id: string, query = "") => call(user, "getOwnJob", jobRoute, { params: { id }, query });
const create = (user: User, body: object) => call(user, "createJob", jobsRoute, { body });
const update = (user: User, id: string, body: object) => call(user, "updateJob", jobRoute, { params: { id }, body });
const close = (user: User, id: string) => call(user, "closeJob", closeRoute, { params: { id } });
const reopen = (user: User, id: string) => call(user, "reopenJob", reopenRoute, { params: { id } });
const complete = (user: User, id: string) => call(user, "completeJob", completeRoute, { params: { id } });
const reactivate = (user: User, id: string, body: object = {}) => call(user, "reactivateJob", reactivateRoute, { params: { id }, body });
const photo = async (user: User) => uploaded(user, await phonePhoto(), { purpose: "JOB_IMAGE", ...PHOTO });

let employer: Awaited<ReturnType<typeof createEmployer>>;
let body: Record<string, unknown>;
beforeEach(async () => {
  employer = await createEmployer();
  const { locationId } = await categoryAndPlace();
  body = { employmentType: "PART_TIME", title: "Evening helper", description: "Help in the evening", category: "other", locationId, contactPhone: "050 123 45 67", payMin: 500, payMax: 700, payPeriod: "MONTH" };
});
const oneDay = (extra: object = {}) => ({ ...body, employmentType: "ONE_DAY", payMin: 60, payMax: null, payPeriod: "JOB", workDate: bakuDate(inDays(3)), startTime: "09:00", durationHours: 8, workersNeeded: 2, ...extra });

describe("who may use the endpoints of own jobs", () => {
  it("is only an employer who is not blocked", async () => {
    const job = await createJob(employer);
    const seeker = await createSeeker();
    expect(await callApi("getOwnJobs", jobsRoute)).toMatchObject({ status: 401 });
    for (const answer of [await list(seeker), await one(seeker, job.id), await create(seeker, body), await update(seeker, job.id, body), await close(seeker, job.id), await reopen(seeker, job.id), await complete(seeker, job.id), await reactivate(seeker, job.id)]) {
      expect(answer).toMatchObject({ status: 403, fields: { form: "employersOnly" } });
    }
    const token = await tokenOf(employer);
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: new Date() } });
    expect(await callApi("createJob", jobsRoute, { token, body })).toMatchObject({ status: 401 });
    expect(await callApi("closeJob", closeRoute, { token, params: { id: job.id } })).toMatchObject({ status: 401 });
    expect((await jobNow(job)).status).toBe("ACTIVE");
  });

  it("never reaches another employer's job", async () => {
    const rival = await createEmployer();
    const job = await createJob(employer);
    for (const answer of [await one(rival, job.id), await update(rival, job.id, body), await close(rival, job.id), await reopen(rival, job.id), await complete(rival, job.id), await reactivate(rival, job.id)]) expect(answer).toMatchObject({ status: 404 });
    expect((await list(rival)).json.items).toEqual([]);
    expect(await jobNow(job)).toEqual(job);
  });
});

describe("GET /me/jobs", () => {
  it("lists every status with its counts and what can be done, in pages", async () => {
    const at = (i: number) => ({ createdAt: new Date(Date.now() - i * 1000) });
    const active = await createJob(employer, at(0));
    const [seekerA, seekerB] = [await createSeeker(), await createSeeker()];
    await createApplication(active, seekerA);
    await createApplication(active, seekerB, { status: "REVIEWED" });
    const jobs = [
      active,
      await createJob(employer, { ...at(1), status: "PENDING", expiresAt: null }),
      await createJob(employer, { ...at(2), status: "REJECTED", rejectReason: "No address", expiresAt: null }),
      await createJob(employer, { ...at(3), status: "CLOSED" }),
      await createJob(employer, { ...at(4), status: "CLOSED", employmentType: "ONE_DAY", workStart: new Date(Date.now() - DAY) }),
      // Past its end, and the archive run has not come yet
      await createJob(employer, { ...at(5), expiresAt: new Date(Date.now() - 1000) }),
      await createJob(employer, { ...at(6), status: "COMPLETED", completedAt: new Date() }),
    ];
    const first = (await list(employer, "?limit=4")).json;
    const second = (await list(employer, `?limit=4&cursor=${first.nextCursor}`)).json;
    expect(second.nextCursor).toBeNull();
    const items = [...first.items, ...second.items];
    expect(items.map(({ id }) => id)).toEqual(jobs.map(({ id }) => id));
    expect(items[0]).toMatchObject({ applications: { total: 2, new: 1, unanswered: 2 }, lastDay: expect.any(String), archivedOn: null });
    expect(items[2]).toMatchObject({ rejectReason: "No address" });
    expect(items[5]).toMatchObject({ lastDay: null, archivedOn: expect.any(String) });
    const can = (job: { status: string; can: Record<string, boolean> }) => [job.status, ...Object.keys(job.can).filter((key) => job.can[key])];
    expect(items.map(can)).toEqual([
      ["ACTIVE", "edit", "close", "complete"],
      ["PENDING", "edit"],
      ["REJECTED", "edit"],
      ["CLOSED", "edit", "reopen", "complete"],
      ["CLOSED", "edit", "complete"],
      ["ARCHIVED", "edit", "reactivate", "complete"],
      ["COMPLETED"],
    ]);
  });

  it("shows an admin's decision as new once", async () => {
    const job = await createJob(employer);
    await db.notification.create({ data: { type: "JOB_APPROVED", sendKey: `test:${job.id}`, jobId: job.id, userId: employer.id } });
    const decisions = async () => (await call(employer, "getMe", meRoute)).json.newJobDecisions;
    expect(await decisions()).toBe(1);
    expect((await list(employer)).json.items[0].newDecision).toBe(true);
    expect((await list(employer)).json.items[0].newDecision).toBe(false);
    expect(await decisions()).toBe(0);
  });
});

describe("POST /me/jobs", () => {
  it("saves a job with its photos, for an admin to read", async () => {
    const ids = [await photo(employer), await photo(employer)];
    const { status, json } = await create(employer, { ...body, imageUploadIds: ids });
    expect(status).toBe(201);
    expect(json).toMatchObject({ status: "PENDING", title: "Evening helper", category: "other", pay: { min: 500, max: 700, period: "MONTH" }, image: { id: expect.any(String) } });
    expect((await jobNow(json)).companyId).toBe(employer.companyId);
    expect((await one(employer, json.id)).json.images).toHaveLength(2);
    // An upload works once
    expect(await create(employer, { ...body, imageUploadIds: ids })).toMatchObject({ status: 422, fields: { imageUploadIds: "uploadInvalid" } });
  });

  it("saves a one-day job at a pin", async () => {
    const { json } = await create(employer, oneDay({ workplace: { kind: "PIN", latitude: 41.63, longitude: 46.64 } }));
    expect(json).toMatchObject({ durationHours: 8, workersNeeded: 2, pay: { min: 60, max: null, period: "JOB" } });
    expect(await jobNow(json)).toMatchObject({ geoSource: "PIN", latitude: 41.63, longitude: 46.64 });
    expect((await one(employer, json.id)).json.form).toMatchObject({ workDate: bakuDate(inDays(3)), startTime: "09:00", workplace: { kind: "PIN", latitude: 41.63, longitude: 46.64 } });
    expect((await one(employer, json.id, "?purpose=copy")).json.form).toMatchObject({ workDate: null, startTime: "09:00" });
  });

  it("answers mistakes under the names of its fields, and they do not count", async () => {
    const fields = async (change: object) => (await create(employer, { ...body, ...change })).fields;
    expect(await fields({ title: " ", contactPhone: "12" })).toMatchObject({ title: "titleRequired", contactPhone: "phoneInvalid" });
    expect(await fields({ category: "no_such" })).toEqual({ category: "categoryRequired" });
    expect(await fields({ locationId: 999_999_999 })).toEqual({ locationId: "locationRequired" });
    expect(await fields({ payMin: 900 })).toHaveProperty("payMax");
    expect(Object.keys((await create(employer, oneDay({ workDate: bakuDate(inDays(-2)) }))).fields)).toEqual(["workDate"]);
    expect(await fields({ imageUploadIds: ["a", "b", "c", "d", "e", "f"].map((c) => `cmupload0000000000000${c}`) })).toEqual({ imageUploadIds: "imagesTooMany" });
    expect(await fields({ imageUploadIds: [await photo(await createEmployer())] })).toEqual({ imageUploadIds: "uploadInvalid" });
    expect(await db.job.count({ where: { companyId: employer.companyId } })).toBe(0);
    expect((await db.rateLimit.findUnique({ where: { key: limitKey("jobDay", employer.id) } }))?.count ?? 0).toBe(0);
  });

  it("stops after 10 jobs a day", async () => {
    await db.rateLimit.create({ data: { key: limitKey("jobDay", employer.id), count: LIMITS.jobDay.max - 1, resetAt: inDays(1) } });
    expect(await create(employer, body)).toMatchObject({ status: 201 });
    expect(await create(employer, body)).toMatchObject({ status: 429, code: "RATE_LIMITED", fields: { form: "tooManyJobs" } });
  });
});

describe("PUT /me/jobs/{id}", () => {
  const published = async (extra: object = {}) => {
    const { json } = await create(employer, { ...body, ...extra });
    await db.job.update({ where: { id: json.id }, data: { status: "ACTIVE", publishedAt: new Date(), expiresAt: inDays(20) } });
    return (await one(employer, json.id)).json;
  };

  it("leaves a job on the site when its form comes back as it was, or only the pay is new", async () => {
    const { id, form } = await published();
    expect(await update(employer, id, form)).toMatchObject({ status: 200, json: { status: "ACTIVE" } });
    expect(await update(employer, id, { ...form, payMin: 600 })).toMatchObject({ json: { status: "ACTIVE", pay: { min: 600 } } });
    expect(await update(employer, id, { ...form, title: "Another title" })).toMatchObject({ json: { status: "PENDING", title: "Another title" } });
  });

  it("keeps the named photos, deletes the others and adds new ones after them", async () => {
    const { id, form, images } = await published({ imageUploadIds: [await photo(employer), await photo(employer)] });
    const { storageKey } = await db.image.findUniqueOrThrow({ where: { id: images[0].id } });
    // Left out: all stay
    await update(employer, id, form);
    expect((await one(employer, id)).json.images).toEqual(images);

    expect(await update(employer, id, { ...form, imageIds: [images[1].id] })).toMatchObject({ json: { status: "ACTIVE" } });
    await Promise.all(afterResponse);
    expect(await isStored(storageKey)).toBe(false);
    expect(await update(employer, id, { ...form, imageUploadIds: [await photo(employer)] })).toMatchObject({ json: { status: "PENDING", image: { id: images[1].id } } });
    expect((await one(employer, id)).json.images).toHaveLength(2);
    const many = await Promise.all([1, 2, 3, 4].map(() => photo(employer)));
    expect(await update(employer, id, { ...form, imageUploadIds: many })).toMatchObject({ status: 422, fields: { imageUploadIds: "imagesTooMany" } });
  });

  it("does not take the old pin to a new place", async () => {
    const { id, form } = await published({ workplace: { kind: "PIN", latitude: 41.63, longitude: 46.64 } });
    const other = await db.location.findFirstOrThrow({ where: { id: { not: form.locationId } } });
    expect(await update(employer, id, { ...form, locationId: other.id })).toMatchObject({ status: 422, fields: { workplace: "pinRequired" } });
  });

  it("is refused once the job is completed", async () => {
    const job = await createJob(employer, { status: "COMPLETED", completedAt: new Date() });
    expect(await update(employer, job.id, body)).toMatchObject({ status: 409, fields: { form: "jobChanged" } });
  });
});

describe("closing, reopening, completing and reactivating", () => {
  it("goes through the same states as on the website, and repeating changes nothing", async () => {
    const job = await createJob(employer);
    const seeker = await createSeeker();
    await createApplication(job, seeker);
    const told = () => db.notification.count({ where: { userId: seeker.id, type: "JOB_CLOSED" } });
    expect(await reopen(employer, job.id)).toMatchObject({ status: 409, fields: { form: "jobChanged" } });
    expect(await reactivate(employer, job.id)).toMatchObject({ status: 200, json: { status: "ACTIVE" } });
    for (let i = 0; i < 2; i++) expect(await close(employer, job.id)).toMatchObject({ status: 200, json: { status: "CLOSED" } });
    expect(await told()).toBe(1);
    for (let i = 0; i < 2; i++) expect(await reopen(employer, job.id)).toMatchObject({ status: 200, json: { status: "PENDING" } });
    for (const action of [close, complete, reactivate]) expect(await action(employer, job.id)).toMatchObject({ status: 409 });

    await db.job.update({ where: { id: job.id }, data: { status: "ACTIVE" } });
    for (let i = 0; i < 2; i++) expect(await complete(employer, job.id)).toMatchObject({ status: 200, json: { status: "COMPLETED" } });
    for (const action of [close, reopen, reactivate]) expect(await action(employer, job.id)).toMatchObject({ status: 409 });
    expect(await told()).toBe(1);
  });

  it("does not reopen a one-day job whose work has started", async () => {
    const job = await createJob(employer, { status: "CLOSED", employmentType: "ONE_DAY", workStart: new Date(Date.now() - 1000) });
    expect(await reopen(employer, job.id)).toMatchObject({ status: 409 });
  });

  it("reactivates for a month, or until a new date", async () => {
    const monthly = await createJob(employer, { status: "ARCHIVED", archivedAt: new Date(), expiresAt: inDays(-1) });
    expect(await reactivate(employer, monthly.id)).toMatchObject({ json: { status: "ACTIVE", archivedOn: null } });
    expect((await jobNow(monthly)).expiresAt!.getTime()).toBeGreaterThan(inDays(25).getTime());

    const day = await createJob(employer, { status: "ARCHIVED", employmentType: "ONE_DAY", workStart: inDays(-1), expiresAt: inDays(-1) });
    expect(await reactivate(employer, day.id)).toMatchObject({ status: 422, fields: { workDate: expect.any(String) } });
    expect(await reactivate(employer, day.id, { workDate: bakuDate(inDays(-1)), startTime: "09:00" })).toMatchObject({ status: 422 });
    expect(await reactivate(employer, day.id, { workDate: bakuDate(inDays(2)), startTime: "09:00" })).toMatchObject({ status: 200, json: { status: "ACTIVE" } });
  });
});
