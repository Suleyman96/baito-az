import { beforeEach, describe, expect, it, vi } from "vitest";
import * as replyRoute from "@/app/api/v1/me/offers/[id]/reply/route";
import * as notificationsRoute from "@/app/api/v1/me/notifications/route";
import { updateApplicationStatus, withdrawApplication } from "@/lib/application-actions";
import { markAnswersSeen } from "@/lib/application-queries";
import { db } from "@/lib/db";
import { reopenOwnJob, reviewJob } from "@/lib/job-actions";
import { rejectLateJobs } from "@/lib/job-archive";
import { respondToOffer, sendJobOffer } from "@/lib/job-offer-actions";
import { getUnseenReviewCount, markReviewsSeen } from "@/lib/job-review-queries";
import type { Email } from "@/lib/notification-email";
import { notifyReview } from "@/lib/notify";
import { notifyAdmins } from "@/lib/notify-admins";
import { sendReport } from "@/lib/report-actions";
import { clearLimit } from "@/server/services/rate-limit";
import { callApi, tokenOf } from "./api";
import { createAdmin, createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs, afterResponse, form } from "./request";

// Never Resend: this one only remembers what it was given
const fake = vi.hoisted(() => ({ configured: true, failing: false, sent: [] as Email[] }));
vi.mock("@/lib/mailer", () => ({
  mailer: {
    get configured() { return fake.configured; },
    send: async (email: Email) => {
      if (fake.failing) throw new Error("No connection");
      fake.sent.push(email);
    },
  },
}));

beforeEach(() => void Object.assign(fake, { configured: true, failing: false, sent: [] }));

const done = async () => void (await Promise.all(afterResponse));
const emailsTo = (user: { email: string | null }) => fake.sent.filter(({ to }) => to === user.email);

describe("the job seeker's email about an answer", () => {
  let seeker: Awaited<ReturnType<typeof createSeeker>>;
  let employer: Awaited<ReturnType<typeof createEmployer>>;
  let job: Awaited<ReturnType<typeof createJob>>;
  let application: Awaited<ReturnType<typeof createApplication>>;

  beforeEach(async () => {
    [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
    job = await createJob(employer);
    application = await createApplication(job, seeker);
  });

  async function answer(...statuses: string[]) {
    await actAs(employer);
    for (const status of statuses) {
      await updateApplicationStatus(form({ id: application.id, status }));
      await done();
    }
  }
  const notification = () => db.notification.findFirstOrThrow({ where: { applicationId: application.id, type: "APPLICATION_STATUS" } });

  it.each(["ACCEPTED", "REJECTED"])("%s: names the job and links to the list, and says no more", async (status) => {
    await answer(status);
    const [email, ...more] = emailsTo(seeker);
    expect(more).toEqual([]);
    expect(email.subject).toBe(`«${job.title}» elanına müraciətinizə cavab var`);
    expect(email.text).toMatch(/\/az\/my\/applications$/m);
    const company = await db.company.findUniqueOrThrow({ where: { id: employer.companyId } });
    for (const secret of [company.name, employer.name, employer.email!, "qəbul", "rədd"]) expect(email.text).not.toContain(secret);
    expect(await notification()).toMatchObject({ emailStatus: "SENT", emailedAt: expect.any(Date) });
  });

  it("is not sent for a look at the application", async () => {
    await answer("REVIEWED");
    expect(fake.sent).toEqual([]);
  });

  it("comes once while the job seeker has not looked, however often the answer changes", async () => {
    await answer("ACCEPTED", "REJECTED", "ACCEPTED", "NEW", "REJECTED", "REVIEWED", "ACCEPTED", "ACCEPTED");
    expect(emailsTo(seeker)).toHaveLength(1);
    // The next one is due a day later
    await db.application.update({ where: { id: application.id }, data: { answerEmailedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) } });
    await answer("REJECTED");
    expect(emailsTo(seeker)).toHaveLength(2);
  });

  it("comes again for a changed answer after they saw the one before", async () => {
    await answer("REJECTED");
    await markAnswersSeen(seeker.id);
    await answer("REJECTED");
    expect(emailsTo(seeker)).toHaveLength(1);
    await answer("ACCEPTED");
    expect(emailsTo(seeker)).toHaveLength(2);
    expect(new Set(fake.sent.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(2);
  });

  it("comes once when two changes happen at the same time", async () => {
    await actAs(employer);
    await Promise.all(["ACCEPTED", "REJECTED", "ACCEPTED", "REJECTED"].map((status) => updateApplicationStatus(form({ id: application.id, status }))));
    await done();
    expect(emailsTo(seeker)).toHaveLength(1);
  });

  it("leaves the date of the answer alone", async () => {
    await answer("ACCEPTED");
    const { updatedAt, answerEmailedAt } = await db.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(answerEmailedAt!.getTime()).toBeGreaterThan(updatedAt.getTime());
  });

  it("is tried again with the next answer when it failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.failing = true;
    await answer("ACCEPTED");
    expect(await notification()).toMatchObject({ emailStatus: "FAILED", emailError: "No connection" });
    fake.failing = false;
    await answer("REJECTED");
    expect(emailsTo(seeker)).toHaveLength(1);
  });

  it("is not sent without an address or an email service; the answer is saved all the same", async () => {
    fake.configured = false;
    await answer("ACCEPTED");
    expect(await notification()).toMatchObject({ emailStatus: "NOT_CONFIGURED" });
    fake.configured = true;
    await db.user.update({ where: { id: seeker.id }, data: { email: null, phone: `+99450${Math.random().toString().slice(2, 9)}` } });
    await answer("REJECTED");
    expect(await notification()).toMatchObject({ emailStatus: "NO_ADDRESS" });
    expect(fake.sent).toEqual([]);
  });

  it("does not go to someone who withdrew", async () => {
    await answer("REVIEWED");
    await actAs(seeker);
    await withdrawApplication(form({ id: application.id }));
    await done();
    await answer("ACCEPTED");
    expect(emailsTo(seeker)).toEqual([]);
  });
});

describe("emails about a job offer", () => {
  let seeker: Awaited<ReturnType<typeof createSeeker>>;
  let employer: Awaited<ReturnType<typeof createEmployer>>;

  beforeEach(async () => {
    [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
    await db.workerProfile.create({ data: { userId: seeker.id, visible: true, primaryProfession: "waiter", district: "zaqatala" } });
  });

  async function send(jobId = "") {
    await actAs(employer);
    const result = await sendJobOffer(seeker.id, undefined, form({ message: "Sabah gələ bilərsiniz?", jobId }));
    await done();
    return result;
  }
  const lastOffer = () => db.jobOffer.findFirstOrThrow({ where: { workerId: seeker.id }, orderBy: { createdAt: "desc" } });
  const notification = (type: "NEW_OFFER" | "OFFER_REPLY") => db.notification.findFirstOrThrow({ where: { type, offer: { workerId: seeker.id } } });

  it("the job seeker hears of the offer and its job, and nothing that is behind login", async () => {
    const job = await createJob(employer);
    expect(await send(job.id)).toMatchObject({ sent: true });
    expect(await send(job.id)).toMatchObject({ errors: { form: "alreadySent" } });
    expect(fake.sent).toHaveLength(1);
    const [email] = emailsTo(seeker);
    expect(email.subject).toBe(`Sizə iş təklifi gəldi: ${job.title}`);
    expect(email.text).toMatch(/\/az\/my\/offers$/m);
    const company = await db.company.findUniqueOrThrow({ where: { id: employer.companyId } });
    for (const secret of [company.name, employer.name, employer.email!, "Sabah"]) expect(email.text).not.toContain(secret);
    expect(await notification("NEW_OFFER")).toMatchObject({ emailStatus: "SENT", emailedAt: expect.any(Date) });
  });

  it("the employer hears of the answer once, but not which it is", async () => {
    await send();
    fake.sent = [];
    const { id } = await lastOffer();
    await actAs(seeker);
    for (const decision of ["DECLINED", "ACCEPTED"]) await respondToOffer(id, undefined, form({ decision, reply: "Vaxtım yoxdur" }));
    await done();
    expect(fake.sent).toHaveLength(1);
    const [email] = emailsTo(employer);
    expect(email.subject).toBe("İş təklifinizə cavab var");
    for (const secret of [seeker.name, seeker.email!, "Vaxtım", "qəbul", "rədd"]) expect(email.text).not.toContain(secret);
    expect(await notification("OFFER_REPLY")).toMatchObject({ emailStatus: "SENT" });
  });

  it("an answer from the app is emailed too", async () => {
    await send();
    const { id } = await lastOffer();
    expect(await callApi("replyToOffer", replyRoute, { token: await tokenOf(seeker), params: { id }, body: { decision: "ACCEPTED", reply: null } })).toMatchObject({ status: 200 });
    await done();
    expect(emailsTo(employer)).toHaveLength(1);
  });

  it("without an address, or when it fails, the offer is saved all the same", async () => {
    fake.failing = true;
    expect(await send()).toMatchObject({ sent: true });
    expect(await notification("NEW_OFFER")).toMatchObject({ emailStatus: "FAILED", emailError: "No connection" });
    fake.failing = false;
    await db.user.update({ where: { id: employer.id }, data: { email: null, phone: `+99450${Math.random().toString().slice(2, 9)}` } });
    await actAs(seeker);
    await respondToOffer((await lastOffer()).id, undefined, form({ decision: "ACCEPTED" }));
    await done();
    expect(await notification("OFFER_REPLY")).toMatchObject({ emailStatus: "NO_ADDRESS" });
    expect(fake.sent).toEqual([]);
  });
});

describe("what an employer hears about a reviewed job", () => {
  let employer: Awaited<ReturnType<typeof createEmployer>>;
  let job: Awaited<ReturnType<typeof createJob>>;

  beforeEach(async () => {
    employer = await createEmployer();
    job = await createJob(employer, { status: "PENDING" });
  });

  async function review(decision: "approve" | "reject", reason = "") {
    await actAs(await createAdmin());
    await reviewJob(form({ id: job.id, decision, reason }));
    await done();
  }
  const list = async () => (await callApi("getNotifications", notificationsRoute, { token: await tokenOf(employer), query: "" })).json.items;

  it("an approved job: one notification and one email", async () => {
    await review("approve");
    await review("reject", "Too late, it is decided");
    expect(await list()).toMatchObject([{ type: "JOB_APPROVED", read: false, actorName: null, job: { id: job.id, title: job.title }, rejectReason: null, application: null, offer: null }]);
    expect(emailsTo(employer)).toMatchObject([{ subject: `Elanınız təsdiqləndi: ${job.title}` }]);
    expect(await getUnseenReviewCount(employer.id)).toBe(1);
    expect(await markReviewsSeen(employer.id)).toBe(1);
    expect(await getUnseenReviewCount(employer.id)).toBe(0);
  });

  it("a rejected job with its reason, and a new notice after the next review", async () => {
    await review("reject", "Maaş yazılmayıb");
    expect(await list()).toMatchObject([{ type: "JOB_REJECTED", rejectReason: "Maaş yazılmayıb" }]);
    expect(emailsTo(employer)[0].text).toContain("Səbəb: Maaş yazılmayıb");
    await markReviewsSeen(employer.id);

    // Edited, as updateJob does it
    await db.job.update({ where: { id: job.id }, data: { status: "PENDING", rejectReason: null } });
    expect(await list()).toMatchObject([{ type: "JOB_REJECTED", rejectReason: null }]);
    await review("reject");
    expect(await list()).toMatchObject([{ type: "JOB_REJECTED", read: false, rejectReason: null }]);
    expect(emailsTo(employer)).toHaveLength(2);
    expect(new Set(fake.sent.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(2);
  });

  it("a double click tells it once", async () => {
    await actAs(await createAdmin());
    await Promise.all([1, 2, 3].map(() => reviewJob(form({ id: job.id, decision: "approve" }))));
    await done();
    expect(await list()).toHaveLength(1);
    expect(emailsTo(employer)).toHaveLength(1);
  });

  it("a one-day job approved after its start is not called published", async () => {
    await review("reject");
    const workStart = new Date(Date.now() - 60 * 1000);
    await db.job.update({ where: { id: job.id }, data: { status: "PENDING", employmentType: "ONE_DAY", workStart, expiresAt: workStart } });
    fake.sent = [];
    await review("approve");
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("ACTIVE");
    // Neither the old notice about the rejection nor a new one
    expect(await list()).toEqual([]);
    expect(fake.sent).toEqual([]);
  });

  it("a failing email leaves the decision as it is", async () => {
    fake.failing = true;
    await review("approve");
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("ACTIVE");
    expect(await db.notification.findFirstOrThrow({ where: { jobId: job.id } })).toMatchObject({ emailStatus: "FAILED" });
  });
});

describe("the admins' email about what waits for them", () => {
  const HOUR = 60 * 60 * 1000;
  // Other test files add jobs and reports too, so the numbers are not exact
  const alerts = () => fake.sent.filter(({ subject }) => subject.startsWith("Yoxlama gözləyir: "));
  beforeEach(() => clearLimit("adminEmail", "all"));

  it("comes once an hour, to every admin, with numbers only", async () => {
    const [admin, employer, seeker] = [await createAdmin(), await createEmployer(), await createSeeker()];
    const job = await createJob(employer, { status: "CLOSED" });
    await actAs(employer);
    await reopenOwnJob(form({ id: job.id }));
    await done();
    const [email, ...more] = emailsTo(admin);
    expect(more).toEqual([]);
    expect(email.subject).toMatch(/^Yoxlama gözləyir: \d+ elan/);
    expect(email.text).toMatch(/\/az\/admin$/m);
    for (const secret of [job.title, employer.name, employer.email!]) expect(email.text).not.toContain(secret);

    const other = await createJob(employer);
    await actAs(seeker);
    expect(await sendReport("JOB", other.id, undefined, form({ reason: "SCAM", details: "" }))).toMatchObject({ sent: true });
    await done();
    expect(emailsTo(admin)).toHaveLength(1);
    await clearLimit("adminEmail", "all");
    await notifyAdmins();
    expect(emailsTo(admin)[1].subject).toMatch(/\d+ şikayət$/);
  });

  it("is tried again when it could not be sent, and never without an email service", async () => {
    await createAdmin();
    await createJob(await createEmployer(), { status: "PENDING" });
    fake.failing = true;
    await notifyAdmins();
    fake.failing = false;
    fake.configured = false;
    await notifyAdmins();
    expect(alerts()).toEqual([]);
    fake.configured = true;
    await notifyAdmins();
    expect(alerts().length).toBeGreaterThan(0);
  });

  it("an employer hears that a one-day job began before anyone reviewed it, once", async () => {
    const employer = await createEmployer();
    const begun = (hours: number) => createJob(employer, { status: "PENDING", employmentType: "ONE_DAY", workStart: new Date(Date.now() - hours * HOUR) });
    const [late, justNow] = [await begun(2), await begun(0)];
    const ids = await rejectLateJobs();
    expect(ids).toContain(late.id);
    expect(ids).not.toContain(justNow.id);
    await notifyReview(late.id);
    expect(await db.job.findUniqueOrThrow({ where: { id: late.id } })).toMatchObject({ status: "REJECTED", rejectReason: expect.stringContaining("Yeni tarix") });
    expect(emailsTo(employer)).toHaveLength(1);
    expect(emailsTo(employer)[0].text).toContain("Yeni tarix");
    expect(await rejectLateJobs()).not.toContain(late.id);
  });
});
