import type { JobCard } from "@baito/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import * as applyRoute from "@/app/api/v1/jobs/[id]/applications/route";
import * as jobRoute from "@/app/api/v1/jobs/[id]/route";
import * as mapRoute from "@/app/api/v1/jobs/map/route";
import * as jobsRoute from "@/app/api/v1/jobs/route";
import * as savedRoute from "@/app/api/v1/me/saved-jobs/route";
import { applyToJob, updateApplicationStatus } from "@/lib/application-actions";
import { getSeekerApplications } from "@/lib/application-queries";
import { db } from "@/lib/db";
import { parseJobFilters } from "@/lib/filters";
import { completeOwnJob, reactivateJob, reopenOwnJob, reviewJob, updateJob } from "@/lib/job-actions";
import { archiveExpiredJobs } from "@/lib/job-archive";
import { getOfferableJobs } from "@/lib/job-offer-queries";
import { getActiveJob, getUpcomingOneDayJobs, searchJobs } from "@/lib/jobs";
import { submitReview } from "@/lib/review-actions";
import { saveJob } from "@/lib/saved-job-actions";
import { sendOffer } from "@/server/services/offers";
import { callApi, tokenOf } from "./api";
import { applicationStatus, categoryAndPlace, createAdmin, createApplication, createEmployer, createJob, createSeeker, jobNow } from "./data";
import { actAs, form, redirectOf } from "./request";

const MINUTE = 60_000;
const point = { latitude: 41.63, longitude: 46.64, geoSource: "PIN" as const, geoExact: true };
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * MINUTE);
/** What the form sends for a moment: the date and time in Baku */
const typed = (moment: Date) => {
  const baku = new Date(moment.getTime() + 4 * 60 * MINUTE).toISOString();
  return { workDate: baku.slice(0, 10), startTime: baku.slice(11, 16) };
};

let employer: Awaited<ReturnType<typeof createEmployer>>;
let seeker: Awaited<ReturnType<typeof createSeeker>>;
let token: string;
beforeEach(async () => {
  [employer, seeker] = await Promise.all([createEmployer(), createSeeker()]);
  token = await tokenOf(seeker);
});

const oneDay = (workStart: Date, data: Parameters<typeof createJob>[1] = {}) => createJob(employer, { employmentType: "ONE_DAY", workStart, durationHours: 5, ...point, ...data });
/** The clock passes the start of the work */
const start = (job: { id: string }) => {
  const past = inMinutes(-1);
  return db.job.update({ where: { id: job.id }, data: { workStart: past, expiresAt: past } });
};
const detail = (id: string) => callApi("getJob", jobRoute, { params: { id } });
const apply = (id: string) => callApi("apply", applyRoute, { token, params: { id }, body: {} });

it("the home page has a one-day job however far ahead it is", async () => {
  const job = await oneDay(inMinutes(20 * 24 * 60));
  expect(await placesOf(job)).toContain("home");
  // The newest of all jobs, whatever their kind
  expect((await searchJobs(parseJobFilters({}))).jobs.map(({ id }) => id)).toContain(job.id);
});

/** Every public place where the job can be found */
async function placesOf(job: { id: string }) {
  const query = `?companyId=${employer.companyId}`;
  const answers = {
    list: await callApi("getJobs", jobsRoute, { query }),
    soon: await callApi("getJobs", jobsRoute, { query: `${query}&sort=workStart` }),
    map: await callApi("getJobsMap", mapRoute, { query: `${query}&north=42&south=41&east=47&west=46` }),
  };
  const found = Object.entries(answers).filter(([, { json }]) => json.items.some(({ id }: Pick<JobCard, "id">) => id === job.id)).map(([name]) => name);
  const { title } = await jobNow(job);
  if ((await searchJobs(parseJobFilters({ q: title }))).jobs.some(({ id }) => id === job.id)) found.push("website");
  if ((await getUpcomingOneDayJobs(1000)).some(({ id }) => id === job.id)) found.push("home");
  if ((await getOfferableJobs(employer.id)).some(({ id }) => id === job.id)) found.push("offers");
  return found;
}

describe("when the work of a one-day job starts", () => {
  it("it leaves every list, before the archive run", async () => {
    const job = await oneDay(inMinutes(3));
    expect(await placesOf(job)).toEqual(["list", "soon", "map", "website", "home", "offers"]);
    expect((await detail(job.id)).status).toBe(200);
    await start(job);
    expect(await placesOf(job)).toEqual([]);
    expect((await jobNow(job)).status).toBe("ACTIVE");
  });

  it("nobody can apply, save it or offer it, and applying says why", async () => {
    const [job, again] = [await oneDay(inMinutes(3)), await oneDay(inMinutes(3))];
    await createApplication(again, seeker, { status: "WITHDRAWN" });
    await Promise.all([start(job), start(again)]);
    await actAs(seeker);
    for (const { id } of [job, again]) {
      expect(await apply(id)).toMatchObject({ status: 404, code: "NOT_FOUND", fields: { form: "jobStarted" } });
      expect(await applyToJob(id, undefined, form({ message: "Hi" }))).toEqual({ error: "jobStarted", message: "Hi" });
    }
    expect(await db.application.count({ where: { jobId: job.id } })).toBe(0);
    expect(await saveJob(job.id, undefined, form({}))).toEqual({ saved: false, error: "jobUnavailable" });
    await db.workerProfile.create({ data: { userId: seeker.id, primaryProfession: "waiter", district: "qax", visible: true } });
    expect(await sendOffer({ id: employer.id, role: "EMPLOYER" }, seeker.id, { message: "Come and work", jobId: job.id })).toMatchObject({ ok: false, fields: { jobId: "jobInvalid" } });
  });

  it("stays in the saved list as closed", async () => {
    const job = await oneDay(inMinutes(3));
    await db.savedJob.create({ data: { jobId: job.id, userId: seeker.id } });
    const open = async () => (await callApi("getSavedJobs", savedRoute, { token })).json.items.map(({ open }: { open: boolean }) => open);
    expect(await open()).toEqual([true]);
    await start(job);
    expect(await open()).toEqual([false]);
  });

  it("its page says so without a contact until it is archived, and the app is told why", async () => {
    const job = await oneDay(inMinutes(3), { contactPhone: "+994501234567" });
    expect(await getActiveJob(job.id)).toMatchObject({ started: false, contact: { method: "PHONE" } });
    await start(job);
    const page = await getActiveJob(job.id);
    expect(page).toMatchObject({ started: true, contact: null });
    expect(JSON.stringify(page)).not.toContain("+994");
    expect(await detail(job.id)).toMatchObject({ status: 404, code: "NOT_FOUND", fields: { form: "jobStarted" } });

    await db.user.update({ where: { id: employer.id }, data: { blockedAt: new Date() } });
    expect(await getActiveJob(job.id)).toBeNull();
    expect((await detail(job.id)).fields).toBeUndefined();
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: null } });

    await archiveExpiredJobs();
    expect((await jobNow(job)).status).toBe("ARCHIVED");
    expect(await getActiveJob(job.id)).toBeNull();
    expect(await apply(job.id)).toMatchObject({ status: 404, fields: { form: "jobUnavailable" } });
  });

  it.each(["ACTIVE", "ARCHIVED"] as const)("%s: the employer still answers, completes and reviews, and the accepted applicant keeps the work", async (status) => {
    const job = await oneDay(inMinutes(3));
    const [other, application] = [await createSeeker(), await createApplication(job, seeker)];
    const refused = await createApplication(job, other);
    const { workStart } = await start(job);
    await db.job.update({ where: { id: job.id }, data: { status } });

    await actAs(employer);
    await updateApplicationStatus(form({ id: application.id, status: "ACCEPTED" }));
    await updateApplicationStatus(form({ id: refused.id, status: "REJECTED" }));
    expect([await applicationStatus(application), await applicationStatus(refused)]).toEqual(["ACCEPTED", "REJECTED"]);
    expect((await getSeekerApplications(seeker.id))[0].work).toMatchObject({ workStart: workStart!.toISOString(), durationHours: 5 });

    await completeOwnJob(form({ id: job.id }));
    expect((await jobNow(job)).status).toBe("COMPLETED");
    expect(await submitReview(job.id, seeker.id, undefined, form({ rating: "5", comment: "Good work" }))).toMatchObject({ saved: true });
  });

  it("a job of another type is not affected", async () => {
    const job = await createJob(employer, { expiresAt: inMinutes(-1) });
    expect(await getActiveJob(job.id)).toBeNull();
    expect((await detail(job.id)).fields).toBeUndefined();
  });
});

describe("putting a one-day job back", () => {
  it("an approval after the start does not list it; the archive run takes it, and the employer can pick a new start", async () => {
    const job = await oneDay(inMinutes(-1), { status: "PENDING", publishedAt: null });
    await actAs(await createAdmin());
    await reviewJob(form({ id: job.id, decision: "approve" }));
    expect((await jobNow(job)).status).toBe("ACTIVE");
    expect(await placesOf(job)).toEqual([]);
    expect(await apply(job.id)).toMatchObject({ status: 404, fields: { form: "jobStarted" } });

    await archiveExpiredJobs();
    expect((await jobNow(job)).status).toBe("ARCHIVED");
    await actAs(employer);
    await reactivateJob(undefined, form({ id: job.id, ...typed(inMinutes(60)) }));
    expect(await placesOf(job)).toContain("list");
  });

  it("needs a new start in the future, and is listed until then", async () => {
    const job = await oneDay(inMinutes(-1));
    await actAs(employer);
    expect(await reactivateJob(undefined, form({ id: job.id }))).toMatchObject({ errors: { workDate: "dateRequired" } });
    expect(await reactivateJob(undefined, form({ id: job.id, ...typed(inMinutes(-1)) }))).toMatchObject({ errors: { workDate: "dateInPast" } });
    expect(await placesOf(job)).toEqual([]);

    // In a few minutes is soon enough
    const { workDate, startTime } = typed(inMinutes(4));
    await reactivateJob(undefined, form({ id: job.id, workDate, startTime }));
    const now = await jobNow(job);
    expect(now).toMatchObject({ status: "ACTIVE", workStart: new Date(`${workDate}T${startTime}:00+04:00`) });
    expect(now.expiresAt).toEqual(now.workStart);
    expect(await placesOf(job)).toContain("list");
  });

  it("cannot be reopened after the start, only edited with a new date", async () => {
    const [started, ahead] = [await oneDay(inMinutes(-1), { status: "CLOSED" }), await oneDay(inMinutes(60), { status: "CLOSED" })];
    await actAs(employer);
    await reopenOwnJob(form({ id: started.id }));
    await reopenOwnJob(form({ id: ahead.id }));
    expect([(await jobNow(started)).status, (await jobNow(ahead)).status]).toEqual(["CLOSED", "PENDING"]);

    const { categoryId, locationId } = await categoryAndPlace();
    const edited = (moment: Date) =>
      form({ employmentType: "ONE_DAY", title: "Edited title", description: "An edited description", categoryId: String(categoryId), locationId: String(locationId), contactPhone: "050 123 45 67", durationHours: "5", ...typed(moment) });
    expect(await updateJob(started.id, undefined, edited(inMinutes(-1)))).toMatchObject({ errors: { workDate: "dateInPast" } });
    expect((await jobNow(started)).status).toBe("CLOSED");
    const before = new Date();
    expect(await redirectOf(updateJob(started.id, undefined, edited(inMinutes(60))))).toBe("/en/my/jobs?updated=1");
    // Whoever was hired before this worked on the earlier day (src/lib/hires.ts). Not so when only the text changed
    expect((await jobNow(started)).publishedAt!.getTime()).toBeGreaterThanOrEqual(before.getTime());
    await redirectOf(updateJob(ahead.id, undefined, edited(inMinutes(60))));
    expect((await jobNow(ahead)).publishedAt).toEqual(ahead.publishedAt);
    const now = await jobNow(started);
    expect(now.status).toBe("PENDING");
    expect(now.expiresAt).toEqual(now.workStart);
  });
});

it("the database refuses a one-day job listed after its start", async () => {
  await expect(oneDay(inMinutes(60), { expiresAt: inMinutes(120) })).rejects.toThrow("Job_one_day_expiry_is_start");
});
