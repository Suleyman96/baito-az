import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { completeOwnJob, reactivateJob } from "@/lib/job-actions";
import { softDeleteUser } from "@/server/services/account-deletion";
import { JOBS_PER_PAGE, listGeneralAgreements, listWork } from "@/server/services/hires";
import { createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs, form } from "./request";

const HOUR = 60 * 60 * 1000;
const fromNow = (hours: number) => new Date(Date.now() + hours * HOUR);
const ADDRESS = "Gizli küçə 7";
const JOB_PHONE = "+994501234567";
const newPhone = () => `+99455${String(Math.floor(2_000_000 + Math.random() * 7_999_999))}`;

let seeker: Awaited<ReturnType<typeof createSeeker>>;
let employer: Awaited<ReturnType<typeof createEmployer>>;
let phone: string;

beforeEach(async () => {
  [seeker, employer] = await Promise.all([createSeeker(), createEmployer({ privatePerson: true })]);
  phone = newPhone();
  await db.user.update({ where: { id: seeker.id }, data: { phone } });
  await db.company.update({ where: { id: employer.companyId }, data: { address: ADDRESS } });
});

const oneDay = (start: number, data: object = {}) =>
  createJob(employer, { employmentType: "ONE_DAY", publishedAt: null, workStart: fromNow(start), durationHours: 2, contactPhone: JOB_PHONE, ...data });
const endOf = ({ workStart }: { workStart: Date | null }) => new Date(workStart!.getTime() + 2 * HOUR);
const hired = (job: { id: string }, person: { id: string } = seeker, data: object = {}) => createApplication(job, person, { status: "ACCEPTED", ...data });
const offer = (job: { id: string } | null, data: object = {}) =>
  db.jobOffer.create({ data: { employerId: employer.id, workerId: seeker.id, jobId: job?.id, message: "Come and work with us", status: "ACCEPTED", respondedAt: new Date(), ...data } });
const view = async (person: { id: string; role: string }, past = false, page = 1) => listWork({ id: person.id, role: person.role as "SEEKER" | "EMPLOYER" }, { past, page });
const jobIds = async (person: { id: string; role: string }, past = false) => (await view(person, past)).items.map(({ id }) => id);

describe("current work", () => {
  it("tells the job seeker when, where and whom to call, and the employer who comes", async () => {
    const job = await oneDay(5);
    const application = await hired(job);
    const mine = await view(seeker);
    expect(mine).toMatchObject({ currentCount: 1, pastCount: 0 });
    expect(mine.items).toMatchObject([{ id: job.id, workStart: job.workStart, durationHours: 2, canComplete: false, hires: [{ canReview: false, reviewsFrom: endOf(job), address: ADDRESS, contact: { method: "PHONE", phone: JOB_PHONE }, worker: null }] }]);
    expect((await view(employer)).items).toMatchObject([{ id: job.id, canComplete: false, hires: [{ id: application.id, source: "application", worker: { id: seeker.id, phone, hasPage: true } }] }]);
  });

  it("is only for the two sides, and only for a yes", async () => {
    const [job, stranger, rival] = [await oneDay(5), await createSeeker(), await createEmployer()];
    const application = await hired(job);
    expect(await jobIds(stranger)).toEqual([]);
    expect(await jobIds(rival)).toEqual([]);
    for (const status of ["NEW", "REVIEWED", "REJECTED", "WITHDRAWN"] as const) {
      await db.application.update({ where: { id: application.id }, data: { status } });
      for (const person of [seeker, employer]) expect([...(await jobIds(person)), ...(await jobIds(person, true))], status).toEqual([]);
    }
  });

  it("keeps a monthly job although its listing ended, and lets the employer complete it", async () => {
    const job = await createJob(employer, { status: "ARCHIVED" });
    await hired(job);
    expect((await view(employer)).items).toMatchObject([{ id: job.id, canComplete: true, ended: false }]);
    await actAs(employer);
    await completeOwnJob(form({ id: job.id }));
    expect(await jobIds(employer)).toEqual([]);
    expect((await view(employer, true)).items).toMatchObject([{ completed: true, canComplete: false, hires: [{ canReview: true }] }]);
    expect((await view(seeker, true)).items).toMatchObject([{ completed: true, hires: [{ canReview: true, contact: null, address: null }] }]);
  });
});

describe("an accepted offer", () => {
  it("shows the job's time and place, but no number and no address, to either side", async () => {
    const job = await oneDay(5);
    await offer(job);
    for (const person of [seeker, employer]) {
      const { items } = await view(person);
      expect(items).toMatchObject([{ id: job.id, workStart: job.workStart, hires: [{ source: "offer" }] }]);
      for (const secret of [ADDRESS, JOB_PHONE, phone, seeker.email, employer.email]) expect(JSON.stringify(items)).not.toContain(secret);
    }
  });

  it("is not a second entry next to the application for the same job", async () => {
    const job = await oneDay(5);
    await offer(job);
    await hired(job);
    expect((await view(employer)).items).toMatchObject([{ hires: [{ source: "application" }] }]);
    expect((await view(employer)).currentCount).toBe(1);
  });

  it("without a job is an agreement of its own, the newest of each pair", async () => {
    await offer(null, { respondedAt: fromNow(-48) });
    const { id } = await offer(null);
    await offer(null, { status: "DECLINED" });
    expect(await jobIds(seeker)).toEqual([]);
    expect(await listGeneralAgreements({ id: employer.id, role: "EMPLOYER" })).toMatchObject([{ id, name: seeker.name }]);
    expect(await listGeneralAgreements({ id: seeker.id, role: "SEEKER" })).toMatchObject([{ id, name: employer.name }]);
  });
});

describe("past work", () => {
  it("a one-day job moves there by itself; the applicant's number does not", async () => {
    const job = await oneDay(-3);
    await hired(job);
    expect(await jobIds(seeker)).toEqual([]);
    expect((await view(seeker, true)).items).toMatchObject([{ id: job.id, workStart: job.workStart, ended: true, completed: false }]);
    const { items } = await view(employer, true);
    expect(items).toMatchObject([{ canComplete: true, ended: true, hires: [{ worker: { id: seeker.id, phone: null } }] }]);
    expect(JSON.stringify(items)).not.toContain(phone);
  });

  it("stays past, without a date, when the job gets a new one; whoever is hired then is current", async () => {
    const job = await oneDay(-3, { status: "ARCHIVED" });
    await hired(job, seeker, { updatedAt: fromNow(-10) });
    await actAs(employer);
    const workDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku" }).format(fromNow(72));
    expect(await reactivateJob(undefined, form({ id: job.id, workDate, startTime: "10:00" }))).toBeUndefined();
    const next = await createSeeker();
    await hired(job, next);
    expect(await jobIds(seeker)).toEqual([]);
    expect((await view(seeker, true)).items).toMatchObject([{ id: job.id, workStart: null, hires: [{ contact: null, address: null }] }]);
    expect((await view(employer)).items).toMatchObject([{ hires: [{ worker: { id: next.id } }] }]);
    expect((await view(employer, true)).items).toMatchObject([{ canComplete: false, hires: [{ worker: { id: seeker.id } }] }]);
  });

  it("comes in pages, the latest first", async () => {
    const jobs = [];
    for (let i = 0; i <= JOBS_PER_PAGE; i++) jobs.push(await oneDay(-3 - i));
    for (const job of jobs) await hired(job);
    const first = await view(seeker, true);
    expect(first).toMatchObject({ page: 1, pageCount: 2, pastCount: JOBS_PER_PAGE + 1 });
    expect(first.items.map(({ id }) => id)).toEqual(jobs.slice(0, JOBS_PER_PAGE).map(({ id }) => id));
    // A page that does not exist is the last one
    expect((await view(seeker, true, 99)).items.map(({ id }) => id)).toEqual([jobs[JOBS_PER_PAGE].id]);
  });
});

describe("people who are blocked or gone", () => {
  it("a blocked side keeps its place without a contact or a link", async () => {
    await hired(await oneDay(5));
    await db.user.update({ where: { id: seeker.id }, data: { blockedAt: new Date() } });
    expect((await view(employer)).items).toMatchObject([{ hires: [{ worker: { hasPage: false, phone: null } }] }]);
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: new Date() } });
    expect((await view(seeker)).items).toMatchObject([{ hasPage: false, company: { hasPage: false }, hires: [{ contact: null, address: null }] }]);
  });

  it("a deleted side is past and has no name", async () => {
    await hired(await oneDay(5));
    const other = await createSeeker();
    await hired(await oneDay(6), other);
    await softDeleteUser(other.id);
    expect(await view(employer)).toMatchObject({ currentCount: 1, pastCount: 1 });
    expect((await view(employer, true)).items).toMatchObject([{ hires: [{ worker: { hasPage: false, phone: null } }] }]);
    await softDeleteUser(employer.id);
    const { items } = await view(seeker, true);
    expect(items).toMatchObject([{ company: { hasPage: false }, hires: [{ contact: null, address: null }] }]);
    expect(JSON.stringify(items)).not.toContain(employer.name);
  });
});
