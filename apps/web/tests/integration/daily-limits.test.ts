import { beforeEach, describe, expect, it } from "vitest";
import * as applyRoute from "@/app/api/v1/jobs/[id]/applications/route";
import { applyToJob } from "@/lib/application-actions";
import { db } from "@/lib/db";
import { createJob as postJob, updateJob } from "@/lib/job-actions";
import { LIMITS, limitKey, type LimitName } from "@/server/services/rate-limit";
import { callApi, tokenOf } from "./api";
import { applicationStatus, categoryAndPlace, createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs, form, redirectOf } from "./request";

const counted = async (name: LimitName, { id }: { id: string }) => (await db.rateLimit.findUnique({ where: { key: limitKey(name, id) } }))?.count ?? 0;
/** All but `left` are used up */
const leave = (name: LimitName, { id }: { id: string }, left: number) => {
  const count = LIMITS[name].max - left;
  const resetAt = new Date(Date.now() + 60 * 60_000);
  return db.rateLimit.upsert({ where: { key: limitKey(name, id) }, create: { key: limitKey(name, id), count, resetAt }, update: { count, resetAt } });
};

let employer: Awaited<ReturnType<typeof createEmployer>>;
beforeEach(async () => {
  employer = await createEmployer();
});

describe("new jobs in a day", () => {
  let written: FormData;
  beforeEach(async () => {
    const { categoryId, locationId } = await categoryAndPlace();
    written = form({
      employmentType: "PART_TIME",
      title: "Evening helper",
      description: "Help in the evening",
      categoryId: String(categoryId),
      locationId: String(locationId),
      contactPhone: "050 123 45 67",
    });
    await actAs(employer);
  });
  const jobs = () => db.job.count({ where: { companyId: employer.companyId } });

  it("are at most 10, and the form comes back as it was", async () => {
    for (let i = 0; i < 10; i++) expect(await redirectOf(postJob(undefined, written))).toBe("/en/my/jobs?created=1");
    expect(await postJob(undefined, written)).toMatchObject({ errors: { form: "tooManyJobs" }, values: { title: "Evening helper" } });
    expect(await jobs()).toBe(10);

    // Someone else's day is their own
    await actAs(await createEmployer());
    expect(await redirectOf(postJob(undefined, written))).toBe("/en/my/jobs?created=1");
  });

  it("holds for requests at the same moment", async () => {
    await leave("jobDay", employer, 2);
    await Promise.allSettled([1, 2, 3, 4, 5].map(() => postJob(undefined, written)));
    expect(await jobs()).toBe(2);
  });

  it("starts over when the day has passed", async () => {
    await leave("jobDay", employer, 0);
    await db.rateLimit.update({ where: { key: limitKey("jobDay", employer.id) }, data: { resetAt: new Date(Date.now() - 1000) } });
    expect(await redirectOf(postJob(undefined, written))).toBe("/en/my/jobs?created=1");
  });

  it("does not count mistakes in the form, and does not stop editing", async () => {
    written.set("title", "");
    await postJob(undefined, written);
    expect(await counted("jobDay", employer)).toBe(0);

    written.set("title", "Evening helper");
    await leave("jobDay", employer, 0);
    const job = await createJob(employer);
    expect(await redirectOf(updateJob(job.id, undefined, written))).toBe("/en/my/jobs?updated=1");
  });
});

describe("new applications in a day", () => {
  let seeker: Awaited<ReturnType<typeof createSeeker>>;
  let token: string;
  beforeEach(async () => {
    seeker = await createSeeker();
    token = await tokenOf(seeker);
  });
  const apply = (jobId: string) => callApi("apply", applyRoute, { token, params: { id: jobId }, body: {} });
  const applications = () => db.application.count({ where: { userId: seeker.id } });

  it("are at most 30, together in the app and on the website", async () => {
    expect(LIMITS.applicationDay.max).toBe(30);
    const [first, second, third] = await Promise.all([1, 2, 3].map(() => createJob(employer)));
    await leave("applicationDay", seeker, 2);
    await actAs(seeker);
    expect(await applyToJob(first.id, undefined, form({}))).toEqual({ applied: true });
    expect((await apply(second.id)).status).toBe(201);

    expect(await apply(third.id)).toMatchObject({ status: 429, fields: { form: "tooManyRequests" } });
    expect(await applyToJob(third.id, undefined, form({ message: "Hi" }))).toEqual({ error: "tooManyRequests", message: "Hi" });
    expect(await applications()).toBe(2);
    // One that was sent is still answered as before
    expect((await apply(second.id)).status).toBe(200);
  });

  it("count once for several clicks, and not when the job is not open", async () => {
    const [job, closed] = await Promise.all([createJob(employer), createJob(employer, { status: "CLOSED" })]);
    await Promise.all([1, 2, 3].map(() => apply(job.id)));
    await apply(job.id);
    expect((await apply(closed.id)).status).toBe(404);
    expect(await counted("applicationDay", seeker)).toBe(1);
  });

  it("include applying again after withdrawing", async () => {
    const application = await createApplication(await createJob(employer), seeker, { status: "WITHDRAWN" });
    await leave("applicationDay", seeker, 0);
    expect(await apply(application.jobId)).toMatchObject({ status: 429, fields: { form: "tooManyRequests" } });
    expect(await applicationStatus(application)).toBe("WITHDRAWN");
  });
});
