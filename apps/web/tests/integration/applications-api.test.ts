import { beforeEach, describe, expect, it, vi } from "vitest";
import * as applyRoute from "@/app/api/v1/jobs/[id]/applications/route";
import * as applicationsRoute from "@/app/api/v1/me/applications/route";
import { applyToJob } from "@/lib/application-actions";
import { DELETED_USER_NAME } from "@/lib/auth/deleted-user";
import { softDeleteUser } from "@/server/services/account-deletion";
import { db } from "@/lib/db";
import { setApplicationStatus } from "@/server/services/applications";
import { callApi, tokenOf } from "./api";
import { applicationStatus, createAdmin, createApplication, createEmployer, createJob, createResume, createSeeker } from "./data";
import { actAs, afterResponse, form } from "./request";

const apply = (token: string | undefined, jobId: string, body: unknown = {}) => callApi("apply", applyRoute, { token, params: { id: jobId }, body });
const list = (token: string | undefined, query = "") => callApi("getMyApplications", applicationsRoute, { token, query });
const applicationsTo = (job: { id: string }) => db.application.count({ where: { jobId: job.id } });

let seeker: Awaited<ReturnType<typeof createSeeker>>;
let employer: Awaited<ReturnType<typeof createEmployer>>;
let job: Awaited<ReturnType<typeof createJob>>;
let token: string;

beforeEach(async () => {
  [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
  [job, token] = await Promise.all([createJob(employer), tokenOf(seeker)]);
});

describe("applying in the app", () => {
  it("sends the current CV and the cleaned message, and notifies the employer once", async () => {
    const resume = await createResume(seeker);
    const first = await apply(token, job.id, { message: " Salam\u0000! " });
    expect(first.status).toBe(201);
    expect(first.json).toMatchObject({ status: "NEW", message: "Salam!", resume: { id: resume.id, fileName: "cv.pdf" }, job: { id: job.id, open: true }, address: null });

    const again = await apply(token, job.id, { message: "Again" });
    expect(again).toMatchObject({ status: 200, json: first.json });
    await Promise.all(afterResponse);
    expect(await db.notification.findMany({ where: { applicationId: first.json.id }, select: { userId: true, type: true } })).toEqual([{ userId: employer.id, type: "NEW_APPLICATION" }]);
  });

  it("still answers with the application when the job has closed since", async () => {
    const first = await apply(token, job.id);
    await db.job.update({ where: { id: job.id }, data: { status: "CLOSED" } });
    const again = await apply(token, job.id);
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({ id: first.json.id, job: { status: "CLOSED", open: false } });
  });

  it("makes one application from simultaneous requests, in the app and on the website", async () => {
    const answers = await Promise.all(Array.from({ length: 6 }, () => apply(token, job.id)));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 200, 200, 200, 200, 201]);
    expect(new Set(answers.map(({ json }) => json.id)).size).toBe(1);
    expect(await applicationsTo(job)).toBe(1);

    const other = await createJob(employer);
    await actAs(seeker);
    const web = await Promise.all([1, 2, 3].map(() => applyToJob(other.id, undefined, form({}))));
    expect(web).toEqual([{ applied: true }, { applied: true }, { applied: true }]);
    expect(await applicationsTo(other)).toBe(1);
    await Promise.all(afterResponse);
    expect(await db.notification.count({ where: { application: { jobId: other.id } } })).toBe(1);
  });

  it("is only for job seekers who are logged in", async () => {
    const [other, admin] = [await createEmployer(), await createAdmin()];
    // An admin's token does not work in the app at all
    expect([(await apply(await tokenOf(admin), job.id)).status, (await list(await tokenOf(admin))).status]).toEqual([401, 401]);
    for (const user of [employer, other]) {
      expect(await apply(await tokenOf(user), job.id)).toMatchObject({ status: 403, code: "FORBIDDEN", fields: { form: "seekersOnly" } });
      expect(await list(await tokenOf(user))).toMatchObject({ status: 403 });
    }
    for (const user of [employer, other, admin]) {
      await actAs(user);
      expect(await applyToJob(job.id, undefined, form({}))).toEqual({ error: "seekersOnly" });
    }
    expect(await apply(undefined, job.id)).toMatchObject({ status: 401 });
    expect(await applicationsTo(job)).toBe(0);
  });

  it("is refused for jobs that are not listed", async () => {
    const [blocked, deleted] = [await createEmployer(), await createEmployer()];
    const jobs = [
      await createJob(employer, { status: "CLOSED" }),
      await createJob(employer, { status: "PENDING" }),
      await createJob(employer, { status: "REJECTED" }),
      await createJob(employer, { status: "COMPLETED" }),
      await createJob(employer, { status: "ARCHIVED" }),
      await createJob(employer, { expiresAt: new Date(Date.now() - 1000) }),
      await createJob(blocked),
      await createJob(deleted),
    ];
    await db.user.update({ where: { id: blocked.id }, data: { blockedAt: new Date() } });
    await softDeleteUser(deleted.id);
    await actAs(seeker);
    for (const { id } of [...jobs, { id: "missing" }]) {
      expect(await apply(token, id)).toMatchObject({ status: 404, code: "NOT_FOUND", fields: { form: "jobUnavailable" } });
      expect(await applyToJob(id, undefined, form({ message: "Hi" }))).toEqual({ error: "jobUnavailable" });
      expect(await applicationsTo({ id })).toBe(0);
    }
  });

  it("needs a CV for a full-time job, and a message that is not too long", async () => {
    const fullTime = await createJob(employer, { employmentType: "FULL_TIME" });
    expect(await apply(token, fullTime.id)).toMatchObject({ status: 422, fields: { form: "resumeRequired" } });
    await actAs(seeker);
    expect(await applyToJob(fullTime.id, undefined, form({ message: "Hi" }))).toEqual({ error: "resumeRequired", message: "Hi" });
    expect(await apply(token, job.id, { message: "x".repeat(1001) })).toMatchObject({ status: 422, fields: { message: "messageLong" } });
    await createResume(seeker);
    expect((await apply(token, fullTime.id)).status).toBe(201);
  });

  it("stops at once for a blocked or deleted job seeker", async () => {
    await db.user.update({ where: { id: seeker.id }, data: { blockedAt: new Date() } });
    expect((await apply(token, job.id)).status).toBe(401);
    expect((await list(token)).status).toBe(401);
    const gone = await createSeeker();
    const goneToken = await tokenOf(gone);
    await softDeleteUser(gone.id);
    expect((await apply(goneToken, job.id)).status).toBe(401);
    expect(await applicationsTo(job)).toBe(0);
  });
});

describe("the list of own applications", () => {
  it("has only the job seeker's own, newest first, in pages", async () => {
    const other = await createSeeker();
    await createApplication(job, other);
    // The first two at the same moment: the pages must still not repeat or skip one
    const times = [3, 3, 2, 1].map((hours) => new Date(Date.now() - hours * 3_600_000));
    for (const createdAt of times) await createApplication(await createJob(employer), seeker, { createdAt });
    const all = (await list(token)).json.items.map(({ id }: { id: string }) => id);
    expect(all).toHaveLength(4);

    const paged: string[] = [];
    let query = "?limit=1";
    for (let page = 0; page < 4; page++) {
      const { json } = await list(token, query);
      paged.push(...json.items.map(({ id }: { id: string }) => id));
      query = `?limit=1&cursor=${json.nextCursor}`;
      if (page === 3) expect(json.nextCursor).toBeNull();
    }
    expect(paged).toEqual(all);
    expect(await list(token, "?cursor=abc")).toMatchObject({ status: 422, fields: { cursor: "invalid" } });
  });

  it("gives a private person's address only once they accepted, and forgets their name when they are gone", async () => {
    const person = await createEmployer({ privatePerson: true });
    await db.company.update({ where: { id: person.companyId }, data: { address: "Gizli küçə 7" } });
    const application = await createApplication(await createJob(person), seeker);
    expect(JSON.stringify((await list(token)).json)).not.toContain("Gizli");
    await setApplicationStatus(person, application.id, "ACCEPTED");
    expect((await list(token)).json.items[0]).toMatchObject({ status: "ACCEPTED", address: "Gizli küçə 7", job: { company: { isPrivatePerson: true } } });
    await softDeleteUser(person.id);
    expect((await list(token)).json.items[0]).toMatchObject({ address: null, job: { open: false, company: { name: DELETED_USER_NAME } } });
  });
});

it("setApplicationStatus is only for the job's employer", async () => {
  const application = await createApplication(job, seeker);
  for (const viewer of [seeker, await createAdmin()]) expect(await setApplicationStatus(viewer, application.id, "ACCEPTED")).toMatchObject({ code: "FORBIDDEN" });
  expect(await setApplicationStatus(await createEmployer(), application.id, "ACCEPTED")).toMatchObject({ code: "NOT_FOUND" });
  expect(await applicationStatus(application)).toBe("NEW");
  expect(await setApplicationStatus(employer, application.id, "ACCEPTED")).toMatchObject({ ok: true });
  expect(await applicationStatus(application)).toBe("ACCEPTED");
});

vi.setConfig({ testTimeout: 20_000 });
