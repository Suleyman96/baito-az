import { beforeEach, describe, expect, it } from "vitest";
import * as savedRoute from "@/app/api/v1/me/saved-jobs/route";
import * as savedJobRoute from "@/app/api/v1/me/saved-jobs/[jobId]/route";
import { softDeleteUser } from "@/server/services/account-deletion";
import { db } from "@/lib/db";
import { saveJob, unsaveJob } from "@/lib/saved-job-actions";
import { getSavedJobs } from "@/lib/saved-job-queries";
import { callApi, tokenOf } from "./api";
import { createEmployer, createJob, createSeeker } from "./data";
import { actAs, form, redirectOf } from "./request";

const list = (token?: string, query = "") => callApi("getSavedJobs", savedRoute, { token, query });
const save = (token: string | undefined, jobId: string) => callApi("saveJob", savedJobRoute, { token, params: { jobId } });
const unsave = (token: string | undefined, jobId: string) => callApi("unsaveJob", savedJobRoute, { token, params: { jobId } });
const rows = (user: { id: string }) => db.savedJob.count({ where: { userId: user.id } });

let seeker: Awaited<ReturnType<typeof createSeeker>>;
let employer: Awaited<ReturnType<typeof createEmployer>>;
let job: Awaited<ReturnType<typeof createJob>>;
let token: string;

beforeEach(async () => {
  [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
  [job, token] = await Promise.all([createJob(employer), tokenOf(seeker)]);
});

const ids = async (query = "") => (await list(token, query)).json.items.map(({ job }: { job: { id: string } }) => job.id);

describe("saved jobs in the app", () => {
  it("are saved and removed, repeated or at the same time", async () => {
    const answers = await Promise.all([1, 2, 3, 4].map(() => save(token, job.id)));
    expect(answers.map(({ status }) => status)).toEqual([204, 204, 204, 204]);
    expect(await rows(seeker)).toBe(1);
    expect((await list(token)).json.items).toMatchObject([{ open: true, job: { id: job.id, saved: true, distanceMeters: null } }]);
    expect([(await unsave(token, job.id)).status, (await unsave(token, job.id)).status, (await unsave(token, "missing")).status]).toEqual([204, 204, 204]);
    expect(await rows(seeker)).toBe(0);
  });

  it("belong to one person; employers have their own list", async () => {
    await save(token, job.id);
    const other = await createSeeker();
    for (const user of [other, employer]) {
      const theirs = await tokenOf(user);
      expect((await list(theirs)).json.items).toEqual([]);
      await unsave(theirs, job.id);
    }
    expect(await rows(seeker)).toBe(1);
    expect((await getSavedJobs(other.id)).total).toBe(0);
    expect((await save(await tokenOf(employer), job.id)).status).toBe(204);
  });

  it("need a login, which a blocked or deleted user no longer has", async () => {
    const answers = async (t?: string) => [(await list(t)).status, (await save(t, job.id)).status, (await unsave(t, job.id)).status];
    expect(await answers()).toEqual([401, 401, 401]);
    await db.user.update({ where: { id: seeker.id }, data: { blockedAt: new Date() } });
    expect(await answers(token)).toEqual([401, 401, 401]);
    const gone = await createSeeker();
    const goneToken = await tokenOf(gone);
    await save(goneToken, job.id);
    await softDeleteUser(gone.id);
    expect(await answers(goneToken)).toEqual([401, 401, 401]);
    expect(await rows(gone)).toBe(0);
  });

  it("can only be jobs that are listed", async () => {
    const blocked = await createEmployer();
    await db.user.update({ where: { id: blocked.id }, data: { blockedAt: new Date() } });
    const hidden = [
      await createJob(employer, { status: "PENDING" }),
      await createJob(employer, { status: "CLOSED" }),
      await createJob(employer, { expiresAt: new Date(Date.now() - 1000) }),
      await createJob(blocked),
      { id: "missing" },
    ];
    for (const { id } of hidden) expect(await save(token, id)).toMatchObject({ status: 404, fields: { form: "jobUnavailable" } });
    expect(await rows(seeker)).toBe(0);
  });

  it("stay as closed when the job ends, and saving again is still fine", async () => {
    await save(token, job.id);
    const open = async () => (await list(token)).json.items.map((item: { open: boolean }) => item.open);
    await db.job.update({ where: { id: job.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await open()).toEqual([false]);
    for (const status of ["ARCHIVED", "CLOSED", "COMPLETED"] as const) {
      await db.job.update({ where: { id: job.id }, data: { status } });
      expect(await open()).toEqual([false]);
      expect((await getSavedJobs(seeker.id)).items).toMatchObject([{ open: false, job: { id: job.id } }]);
    }
    expect((await save(token, job.id)).status).toBe(204);
  });

  it("are left out while nobody has approved a change or the employer is blocked, and come back", async () => {
    await save(token, job.id);
    for (const status of ["PENDING", "REJECTED"] as const) {
      await db.job.update({ where: { id: job.id }, data: { status } });
      expect([await ids(), (await getSavedJobs(seeker.id)).total]).toEqual([[], 0]);
    }
    await db.job.update({ where: { id: job.id }, data: { status: "ACTIVE" } });
    expect(await ids()).toEqual([job.id]);
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: new Date() } });
    expect(await ids()).toEqual([]);
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: null } });
    expect(await ids()).toEqual([job.id]);
    await softDeleteUser(employer.id);
    expect(await ids()).toEqual([]);
  });

  it("come last saved first, in pages, and hide a private person's address and exact place", async () => {
    const person = await createEmployer({ privatePerson: true });
    await db.company.update({ where: { id: person.companyId }, data: { address: "Gizli küçə 7" } });
    const jobs = [await createJob(person, { latitude: 41.63, longitude: 46.64, geoSource: "PIN" }), job, await createJob(employer)];
    for (const [hours, { id }] of jobs.entries()) await db.savedJob.create({ data: { userId: seeker.id, jobId: id, createdAt: new Date(Date.now() - hours * 3_600_000) } });

    const first = (await list(token, "?limit=2")).json;
    expect(first.items[0].job).toMatchObject({ company: { isPrivatePerson: true }, position: { latitude: 41.63, longitude: 46.64, approximate: true } });
    expect(JSON.stringify(first)).not.toContain("Gizli");
    const second = (await list(token, `?limit=2&cursor=${first.nextCursor}`)).json;
    expect([...first.items, ...second.items].map(({ job }: { job: { id: string } }) => job.id)).toEqual(jobs.map(({ id }) => id));
    expect(second.nextCursor).toBeNull();
    expect((await getSavedJobs(seeker.id)).items.map((item) => item.job.id)).toEqual(jobs.map(({ id }) => id));
  });
});

describe("saved jobs on the website", () => {
  it("are saved and removed by the actions", async () => {
    await actAs(seeker);
    expect(await saveJob(job.id, undefined, form({}))).toEqual({ saved: true });
    expect(await rows(seeker)).toBe(1);
    expect(await unsaveJob(job.id, undefined, form({}))).toEqual({ saved: false });
    expect(await rows(seeker)).toBe(0);
    expect(await saveJob("missing", undefined, form({}))).toEqual({ saved: false, error: "jobUnavailable" });
  });

  it("send a visitor to log in and then back, never to another site", async () => {
    await actAs(null);
    const next = async (fields: Record<string, string>) => new URL(await redirectOf(saveJob(job.id, undefined, form(fields))), "http://test").searchParams.get("next");
    expect(await next({})).toBe(`/en/jobs/${job.id}`);
    expect(await next({ next: "/en/jobs?q=bag" })).toBe("/en/jobs?q=bag");
    expect(await next({ next: "https://evil.example" })).toBe(`/en/jobs/${job.id}`);
  });
});
