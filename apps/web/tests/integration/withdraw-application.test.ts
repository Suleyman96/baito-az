import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as download } from "@/app/api/resumes/[id]/route";
import * as applyRoute from "@/app/api/v1/jobs/[id]/applications/route";
import * as withdrawRoute from "@/app/api/v1/me/applications/[id]/withdraw/route";
import { applyToJob, updateApplicationStatus, withdrawApplication } from "@/lib/application-actions";
import { getEmployerApplication, getEmployerApplications, getUnseenApplicationCount, markApplicationSeen } from "@/lib/application-queries";
import { db } from "@/lib/db";
import { completeOwnJob } from "@/lib/job-actions";
import { notifyNewApplication } from "@/lib/notify";
import { getPendingReviews } from "@/lib/review-queries";
import { setApplicationStatus } from "@/server/services/applications";
import { getVisibleAddress } from "@/server/services/company-address";
import { LIMITS } from "@/server/services/rate-limit";
import { callApi, tokenOf } from "./api";
import { applicationStatus, createAdmin, createApplication, createEmployer, createJob, createResume, createSeeker } from "./data";
import { actAs, afterResponse, form, redirectOf } from "./request";

vi.setConfig({ testTimeout: 20_000 });

const withdraw = (token: string | undefined, id: string) => callApi("withdrawApplication", withdrawRoute, { token, params: { id } });
const apply = (token: string, jobId: string, body: unknown = {}) => callApi("apply", applyRoute, { token, params: { id: jobId }, body });
const answered = () => Promise.all(afterResponse);
const messagesTo = (user: { id: string }) => db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" }, select: { type: true, readAt: true, emailStatus: true } });

async function cvStatus(user: { id: string }, id: string) {
  await actAs(user);
  return (await download(new Request(`http://localhost/api/resumes/${id}`), { params: Promise.resolve({ id }) })).status;
}

let seeker: Awaited<ReturnType<typeof createSeeker>>;
let employer: Awaited<ReturnType<typeof createEmployer>>;
let job: Awaited<ReturnType<typeof createJob>>;
let token: string;

beforeEach(async () => {
  [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
  [job, token] = await Promise.all([createJob(employer), tokenOf(seeker)]);
});

describe("withdrawing an application", () => {
  it("is possible after every answer but no, and repeating it changes nothing", async () => {
    for (const status of ["NEW", "REVIEWED", "ACCEPTED"] as const) {
      const application = await createApplication(await createJob(employer), seeker, { status });
      const first = await withdraw(token, application.id);
      expect(first).toMatchObject({ status: 200, json: { id: application.id, status: "WITHDRAWN", resume: null, address: null } });
      expect(await withdraw(token, application.id)).toEqual(first);
      await answered();
      expect(await db.notification.count({ where: { applicationId: application.id } })).toBe(1);
    }
  });

  it("is possible for a job that is not listed any more, but not once it is completed or the answer was no", async () => {
    for (const status of ["CLOSED", "ARCHIVED", "PENDING", "REJECTED"] as const) {
      const application = await createApplication(await createJob(employer, { status }), seeker);
      expect((await withdraw(token, application.id)).status).toBe(200);
    }
    const refused = [
      await createApplication(job, seeker, { status: "REJECTED" }),
      await createApplication(await createJob(employer, { status: "COMPLETED" }), seeker, { status: "ACCEPTED" }),
      await createApplication(await createJob(employer, { status: "COMPLETED" }), seeker),
    ];
    await actAs(seeker);
    for (const application of refused) {
      expect(await withdraw(token, application.id)).toMatchObject({ status: 409, code: "CONFLICT", fields: { form: "notWithdrawable" } });
      await withdrawApplication(form({ id: application.id }));
      expect(await applicationStatus(application)).toBe(application.status);
    }
    await answered();
    expect(await db.notification.count({ where: { applicationId: { in: refused.map(({ id }) => id) } } })).toBe(0);
  });

  it("is only for the person who applied", async () => {
    const application = await createApplication(job, seeker);
    const [other, admin] = await Promise.all([createSeeker(), createAdmin()]);
    expect(await withdraw(await tokenOf(other), application.id)).toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(await withdraw(token, "missing")).toMatchObject({ status: 404 });
    expect(await withdraw(undefined, application.id)).toMatchObject({ status: 401 });
    expect(await withdraw(await tokenOf(employer), application.id)).toMatchObject({ status: 403, fields: { form: "seekersOnly" } });
    // An admin's token does not work in the app at all
    expect(await withdraw(await tokenOf(admin), application.id)).toMatchObject({ status: 401 });

    await actAs(other);
    await withdrawApplication(form({ id: application.id }));
    for (const user of [employer, admin, null]) {
      await actAs(user);
      expect(await redirectOf(withdrawApplication(form({ id: application.id })))).toBe("/en");
    }
    await db.user.update({ where: { id: seeker.id }, data: { blockedAt: new Date() } });
    expect((await withdraw(token, application.id)).status).toBe(401);
    expect(await applicationStatus(application)).toBe("NEW");
  });
});

describe("what the employer has after a withdrawal", () => {
  it("is a message, the name and the dates: no CV, message or contacts, and no way to answer", async () => {
    const resume = await createResume(seeker);
    const application = await createApplication(job, seeker, { resumeId: resume.id, message: "Call me" });
    await notifyNewApplication(application.id);
    expect(await cvStatus(employer, resume.id)).toBe(200);
    expect(await getEmployerApplication(employer.id, application.id)).toMatchObject({ message: "Call me", user: { email: seeker.email } });
    expect(await getUnseenApplicationCount(employer.id)).toBe(1);

    await actAs(seeker);
    await withdrawApplication(form({ id: application.id }));
    await answered();
    // The new-application message is replaced, so the header counts this application once
    expect(await messagesTo(employer)).toEqual([
      { type: "NEW_APPLICATION", readAt: expect.any(Date), emailStatus: "NOT_CONFIGURED" },
      { type: "APPLICATION_WITHDRAWN", readAt: null, emailStatus: "NOT_CONFIGURED" },
    ]);
    expect(await getUnseenApplicationCount(employer.id)).toBe(1);

    const seen = await getEmployerApplication(employer.id, application.id);
    expect(seen).toMatchObject({ status: "WITHDRAWN", message: null, resume: null, user: { name: seeker.name, email: null, phone: null } });
    expect(JSON.stringify([seen, await getEmployerApplications(employer.id)])).not.toMatch(new RegExp(`${seeker.email}|${resume.id}|Call me`));
    expect(await cvStatus(employer, resume.id)).toBe(404);
    // Still the job seeker's current CV
    expect(await cvStatus(seeker, resume.id)).toBe(200);

    await actAs(employer);
    for (const status of ["ACCEPTED", "NEW", "WITHDRAWN"]) await updateApplicationStatus(form({ id: application.id, status }));
    expect(await setApplicationStatus(employer, application.id, "ACCEPTED")).toMatchObject({ code: "NOT_FOUND" });
    expect(await applicationStatus(application)).toBe("WITHDRAWN");
    await markApplicationSeen(employer.id, application.id);
    expect(await getUnseenApplicationCount(employer.id)).toBe(0);
  });

  it("does not include the job seeker's decision to make: employers cannot withdraw for them", async () => {
    const application = await createApplication(job, seeker);
    await actAs(employer);
    await updateApplicationStatus(form({ id: application.id, status: "WITHDRAWN" }));
    expect(await applicationStatus(application)).toBe("NEW");
  });

  it("deletes a CV that was kept only for this employer, not one that another employer has", async () => {
    const [onlyHere, elsewhere] = [await createResume(seeker, "One"), await createResume(seeker, "Two")];
    await createResume(seeker, "Current");
    const otherJob = await createJob(await createEmployer());
    await createApplication(otherJob, seeker, { resumeId: elsewhere.id });
    const first = await createApplication(job, seeker, { resumeId: onlyHere.id });
    const second = await createApplication(await createJob(employer), seeker, { resumeId: elsewhere.id });
    for (const { id } of [first, second]) expect((await withdraw(token, id)).status).toBe(200);
    expect(await db.resume.findMany({ where: { id: { in: [onlyHere.id, elsewhere.id] } }, select: { id: true } })).toEqual([{ id: elsewhere.id }]);
    expect(await cvStatus(employer, elsewhere.id)).toBe(404);
  });
});

it("an accepted job seeker loses a private person's address at once, and there is nobody to review", async () => {
  const person = await createEmployer({ privatePerson: true });
  await db.company.update({ where: { id: person.companyId }, data: { address: "Gizli küçə 7" } });
  const theirJob = await createJob(person);
  const application = await createApplication(theirJob, seeker, { status: "ACCEPTED" });
  const company = await db.company.findUniqueOrThrow({ where: { id: person.companyId } });
  expect(await getVisibleAddress(seeker, company, theirJob.id)).toBe("Gizli küçə 7");

  const { json } = await withdraw(token, application.id);
  expect(JSON.stringify(json)).not.toContain("Gizli");
  expect(await getVisibleAddress(seeker, company, theirJob.id)).toBeNull();

  await actAs(person);
  await completeOwnJob(form({ id: theirJob.id }));
  expect([await getPendingReviews({ id: seeker.id, role: "SEEKER" }), await getPendingReviews({ id: person.id, role: "EMPLOYER" })]).toEqual([[], []]);
});

describe("applying again after withdrawing", () => {
  it("makes the same application new, with today's CV and message, and tells the employer again", async () => {
    await createResume(seeker, "Old");
    const first = await apply(token, job.id, { message: "First" });
    await db.application.update({ where: { id: first.json.id }, data: { createdAt: new Date(Date.now() - 86_400_000), status: "ACCEPTED" } });
    await withdraw(token, first.json.id);
    const resume = await createResume(seeker, "New");
    const again = await apply(token, job.id, { message: "Second" });
    expect(again).toMatchObject({ status: 201, json: { id: first.json.id, status: "NEW", message: "Second", resume: { id: resume.id } } });
    expect(Date.now() - Date.parse(again.json.createdAt)).toBeLessThan(60_000);
    await answered();
    expect(await messagesTo(employer)).toEqual([{ type: "NEW_APPLICATION", readAt: null, emailStatus: "NOT_CONFIGURED" }]);

    // The second withdrawal is news as well
    await withdraw(token, first.json.id);
    await answered();
    expect((await messagesTo(employer)).map(({ type }) => type)).toEqual(["NEW_APPLICATION", "APPLICATION_WITHDRAWN"]);
  });

  it("works on the website, once for several clicks", async () => {
    const application = await createApplication(job, seeker, { status: "WITHDRAWN" });
    await actAs(seeker);
    const clicks = await Promise.all([1, 2, 3].map(() => applyToJob(job.id, undefined, form({ message: "Again" }))));
    expect(clicks).toEqual([{ applied: true }, { applied: true }, { applied: true }]);
    await answered();
    expect(await db.application.findMany({ where: { jobId: job.id }, select: { id: true, status: true } })).toEqual([{ id: application.id, status: "NEW" }]);
    expect(await messagesTo(employer)).toHaveLength(1);
  });

  it("needs an open job, and the CV a full-time job asks for", async () => {
    const fullTime = await createJob(employer, { employmentType: "FULL_TIME" });
    const closed = await createJob(employer, { status: "CLOSED" });
    for (const { id } of [fullTime, closed]) await createApplication({ id }, seeker, { status: "WITHDRAWN" });
    expect(await apply(token, fullTime.id)).toMatchObject({ status: 422, fields: { form: "resumeRequired" } });
    expect(await apply(token, closed.id)).toMatchObject({ status: 404, fields: { form: "jobUnavailable" } });
  });

  it("is limited, so an employer cannot be flooded with messages; withdrawing is not", async () => {
    const application = await createApplication(job, seeker, { status: "WITHDRAWN" });
    for (let i = 0; i < LIMITS.applyAgain.max; i++) {
      expect((await apply(token, job.id)).status).toBe(201);
      expect((await withdraw(token, application.id)).status).toBe(200);
    }
    expect(await apply(token, job.id)).toMatchObject({ status: 429, fields: { form: "tooManyRequests" } });
    await actAs(seeker);
    expect(await applyToJob(job.id, undefined, form({ message: "Hi" }))).toEqual({ error: "tooManyRequests", message: "Hi" });
    expect(await applicationStatus(application)).toBe("WITHDRAWN");
  });
});

describe("two things at the same moment", () => {
  /** Runs `second` while the change of `first` is made but not committed, so that it has to wait for it */
  async function during<T>(first: (tx: Pick<typeof db, "application" | "job">) => Promise<unknown>, second: () => Promise<T>) {
    let waiting: Promise<T> | undefined;
    let done = false;
    await db.$transaction(async (tx) => {
      await first(tx);
      waiting = second().finally(() => (done = true));
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(done).toBe(false);
    });
    return waiting!;
  }
  const set = (id: string, status: "ACCEPTED" | "REJECTED" | "WITHDRAWN") => (tx: Pick<typeof db, "application">) => tx.application.update({ where: { id }, data: { status } });

  it("withdrawn just before the employer accepts: it stays withdrawn", async () => {
    const { id } = await createApplication(job, seeker);
    expect(await during(set(id, "WITHDRAWN"), () => setApplicationStatus(employer, id, "ACCEPTED"))).toMatchObject({ code: "NOT_FOUND" });
    expect(await applicationStatus({ id })).toBe("WITHDRAWN");
  });

  it("accepted just before the withdrawal: it is withdrawn", async () => {
    const { id } = await createApplication(job, seeker);
    expect((await during(set(id, "ACCEPTED"), () => withdraw(token, id))).status).toBe(200);
    expect(await applicationStatus({ id })).toBe("WITHDRAWN");
  });

  it("rejected or completed just before the withdrawal: it is refused", async () => {
    const { id } = await createApplication(job, seeker);
    expect((await during(set(id, "REJECTED"), () => withdraw(token, id))).status).toBe(409);
    const other = await createJob(employer);
    const hired = await createApplication(other, seeker, { status: "ACCEPTED" });
    expect((await during((tx) => tx.job.update({ where: { id: other.id }, data: { status: "COMPLETED" } }), () => withdraw(token, hired.id))).status).toBe(409);
    expect(await applicationStatus(hired)).toBe("ACCEPTED");
  });

  it("ends withdrawn whatever the order of many real requests, with one message", async () => {
    for (let round = 0; round < 5; round++) {
      const { id } = await createApplication(await createJob(employer), seeker);
      const answers = await Promise.all([withdraw(token, id), setApplicationStatus(employer, id, "ACCEPTED"), withdraw(token, id), setApplicationStatus(employer, id, "REVIEWED"), withdraw(token, id)]);
      expect([answers[0], answers[2], answers[4]]).toMatchObject([{ status: 200 }, { status: 200 }, { status: 200 }]);
      expect(await applicationStatus({ id })).toBe("WITHDRAWN");
      await answered();
      expect(await db.notification.count({ where: { applicationId: id } })).toBe(1);
    }
  });
});
