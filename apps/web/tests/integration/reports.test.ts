import { describe, expect, it } from "vitest";
import * as jobRoute from "@/app/api/v1/jobs/[id]/route";
import * as meRoute from "@/app/api/v1/me/route";
import * as offersRoute from "@/app/api/v1/me/offers/route";
import * as myReviewsRoute from "@/app/api/v1/me/reviews/route";
import * as reportsRoute from "@/app/api/v1/reports/route";
import { db } from "@/lib/db";
import { handleReport as handleAction, sendReport } from "@/lib/report-actions";
import { softDeleteUser } from "@/server/services/account-deletion";
import { LIMITS } from "@/server/services/rate-limit";
import { deleteOldReports, handleReport, listReports } from "@/server/services/reports";
import { callApi, tokenOf } from "./api";
import { createAdmin, createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs, form, redirectOf } from "./request";

type Target = "JOB" | "USER" | "REVIEW" | "OFFER";
const report = async (user: { id: string }, targetType: Target, targetId: string, data: object = {}) =>
  callApi("createReport", reportsRoute, { token: await tokenOf(user), body: { targetType, targetId, reason: "SCAM", ...data } });
const reportsBy = (user: { id: string }) => db.report.findMany({ where: { reporterId: user.id } });

async function reviewAndOffer() {
  const [employer, seeker] = [await createEmployer(), await createSeeker()];
  const job = await createJob(employer, { status: "COMPLETED", completedAt: new Date() });
  await createApplication(job, seeker, { status: "ACCEPTED" });
  const review = await db.review.create({ data: { jobId: job.id, authorId: seeker.id, subjectId: employer.id, rating: 1, comment: "Bad words" } });
  const offer = await db.jobOffer.create({ data: { employerId: employer.id, workerId: seeker.id, message: "A strange offer" } });
  return { employer, seeker, job, review, offer };
}
/** What an admin sees of this person's reports */
async function adminSees(reporter: { id: string }, handled = false) {
  const result = await listReports(await createAdmin(), handled);
  if (!result.ok) throw new Error(result.code);
  return result.data.reports.filter((row) => row.reporter?.id === reporter.id);
}

describe("POST /reports", () => {
  it("saves one report per person and thing, for each kind", async () => {
    const { employer, seeker, review, offer } = await reviewAndOffer();
    const job = await createJob(employer);
    expect(await report(seeker, "JOB", job.id, { details: "  Asks for money  " })).toMatchObject({ status: 204 });
    expect(await report(seeker, "USER", employer.id)).toMatchObject({ status: 204 });
    expect(await report(seeker, "OFFER", offer.id)).toMatchObject({ status: 204 });
    expect(await report(employer, "REVIEW", review.id)).toMatchObject({ status: 204 });
    expect(await report(seeker, "JOB", job.id, { reason: "SPAM", details: "Again" })).toMatchObject({ status: 204 });
    expect(await reportsBy(seeker)).toHaveLength(3);
    expect(await db.report.findFirstOrThrow({ where: { reporterId: seeker.id, jobId: job.id } })).toMatchObject({ reason: "SCAM", details: "Asks for money", status: "OPEN", handledAt: null });
  });

  it("refuses one's own things, unknown ones and wrong input", async () => {
    const { employer, seeker, review, offer } = await reviewAndOffer();
    const job = await createJob(employer);
    const own: [{ id: string }, Target, string][] = [[employer, "JOB", job.id], [seeker, "USER", seeker.id], [seeker, "REVIEW", review.id], [employer, "OFFER", offer.id]];
    for (const [user, type, id] of own) expect(await report(user, type, id), type).toMatchObject({ status: 422, fields: { targetId: "invalid" } });
    for (const type of ["JOB", "USER", "REVIEW", "OFFER"] as const) expect(await report(seeker, type, "cmunknown0000000000001"), type).toMatchObject({ status: 404 });
    expect(await report(seeker, "JOB", job.id, { reason: "BORING" })).toMatchObject({ status: 422 });
    expect(await report(seeker, "JOB", job.id, { details: "x".repeat(1001) })).toMatchObject({ status: 422, fields: { details: "textTooLong" } });
    expect(await callApi("createReport", reportsRoute, { body: { targetType: "JOB", targetId: job.id, reason: "SPAM" } })).toMatchObject({ status: 401 });
    expect(await reportsBy(seeker)).toEqual([]);
  });

  it("does not tell strangers that something hidden exists", async () => {
    const { employer, offer } = await reviewAndOffer();
    const [stranger, applicant, blocked, deleted, admin] = [await createSeeker(), await createSeeker(), await createEmployer(), await createSeeker(), await createAdmin()];
    const [waiting, blockedJob] = [await createJob(employer, { status: "PENDING", publishedAt: null, expiresAt: null }), await createJob(blocked)];
    const closed = await createJob(employer, { status: "CLOSED" });
    await createApplication(closed, applicant);
    await db.user.update({ where: { id: blocked.id }, data: { blockedAt: new Date() } });
    await softDeleteUser(deleted.id);
    const hidden: [Target, string][] = [["JOB", waiting.id], ["JOB", closed.id], ["JOB", blockedJob.id], ["OFFER", offer.id], ["USER", blocked.id], ["USER", deleted.id], ["USER", admin.id]];
    for (const [type, id] of hidden) expect(await report(stranger, type, id), type).toMatchObject({ status: 404 });
    // Someone who applied still sees the closed job
    expect(await report(applicant, "JOB", closed.id)).toMatchObject({ status: 204 });
  });

  it("is refused for blocked and deleted people", async () => {
    const [blocked, deleted, job] = [await createSeeker(), await createSeeker(), await createJob(await createEmployer())];
    const tokens = [await tokenOf(blocked), await tokenOf(deleted)];
    await db.user.update({ where: { id: blocked.id }, data: { blockedAt: new Date() } });
    await softDeleteUser(deleted.id);
    for (const token of tokens) {
      const answer = await callApi("createReport", reportsRoute, { token, body: { targetType: "JOB", targetId: job.id, reason: "SPAM" } });
      expect([401, 403]).toContain(answer.status);
    }
    expect(await db.report.count({ where: { jobId: job.id } })).toBe(0);
  });

  it("has an hourly limit per person, which repeating does not use up", async () => {
    const [seeker, other, employer] = [await createSeeker(), await createSeeker(), await createEmployer()];
    const jobs = [];
    for (let i = 0; i <= LIMITS.reportHour.max; i++) jobs.push(await createJob(employer));
    for (const job of jobs.slice(0, -1)) {
      await report(seeker, "JOB", job.id);
      expect(await report(seeker, "JOB", job.id)).toMatchObject({ status: 204 });
    }
    expect(await report(seeker, "JOB", jobs.at(-1)!.id)).toMatchObject({ status: 429 });
    expect(await report(other, "JOB", jobs.at(-1)!.id)).toMatchObject({ status: 204 });
  });

  it("never shows the reported person anything", async () => {
    const { employer, seeker, review, offer } = await reviewAndOffer();
    const token = [await tokenOf(seeker), await tokenOf(employer)];
    const job = await createJob(employer);
    const look = async () => [
      (await callApi("getMe", meRoute, { token: token[0] })).json,
      (await callApi("getOffers", offersRoute, { token: token[0] })).json,
      (await callApi("getMyReviews", myReviewsRoute, { token: token[0] })).json,
      (await callApi("getMe", meRoute, { token: token[1] })).json,
      (await callApi("getMyReviews", myReviewsRoute, { token: token[1] })).json,
      (await callApi("getJob", jobRoute, { token: token[1], params: { id: job.id } })).json,
    ];
    await look();
    const before = await look();
    await report(employer, "REVIEW", review.id);
    await report(employer, "USER", seeker.id);
    await report(seeker, "JOB", job.id);
    await report(seeker, "OFFER", offer.id);
    expect(await look()).toEqual(before);
    expect(await db.notification.count({ where: { userId: { in: [seeker.id, employer.id] } } })).toBe(0);
  });
});

describe("the website's report form", () => {
  it("answers with what is wrong, and with `sent` also the second time", async () => {
    const [seeker, employer] = [await createSeeker(), await createEmployer()];
    const job = await createJob(employer);
    const send = (fields: Record<string, string>, id = job.id) => sendReport("JOB", id, undefined, form(fields));
    await actAs(null);
    expect((await send({ reason: "SPAM" }))?.errors).toEqual({ form: "loginRequired" });
    await actAs(seeker);
    expect(await send({ details: "Hm" })).toEqual({ errors: { reason: "reasonRequired" }, values: { reason: "", details: "Hm" } });
    expect((await send({ reason: "SPAM" }, "cmunknown0000000000001"))?.errors).toEqual({ form: "notAvailable" });
    expect(await send({ reason: "SPAM" })).toEqual({ errors: {}, values: {}, sent: true });
    expect(await send({ reason: "SPAM" })).toMatchObject({ sent: true });
    await actAs(employer);
    expect((await send({ reason: "SPAM" }))?.errors).toEqual({ form: "ownContent" });
  });
});

describe("handling reports", () => {
  it("is for admins only", async () => {
    const { employer, seeker, review } = await reviewAndOffer();
    await report(employer, "REVIEW", review.id);
    const [{ id }] = await reportsBy(employer);
    for (const person of [employer, seeker]) {
      expect(await listReports(person, false)).toMatchObject({ ok: false, code: "FORBIDDEN" });
      expect(await handleReport(person, id, "RESOLVED")).toMatchObject({ ok: false, code: "FORBIDDEN" });
    }
    for (const person of [employer, seeker, null]) {
      await actAs(person);
      expect(await redirectOf(handleAction(form({ id, decision: "RESOLVED" })))).toBe("/en");
    }
    expect(await reportsBy(employer)).toMatchObject([{ status: "OPEN" }]);
  });

  it("shows who and what was reported, and moves a report to the handled ones once", async () => {
    const { employer, seeker, review, offer } = await reviewAndOffer();
    await report(employer, "REVIEW", review.id);
    await report(seeker, "OFFER", offer.id);
    expect(await adminSees(employer)).toMatchObject([{ text: "Bad words", rating: 1, responsible: { id: seeker.id } }]);
    expect(await adminSees(seeker)).toMatchObject([{ text: "A strange offer", responsible: { id: employer.id } }]);

    const [{ id }] = await reportsBy(employer);
    await actAs(await createAdmin());
    await handleAction(form({ id, decision: "nonsense" }));
    expect(await adminSees(employer)).toHaveLength(1);
    await handleAction(form({ id, decision: "DISMISSED" }));
    await handleAction(form({ id, decision: "RESOLVED" }));
    expect(await adminSees(employer)).toEqual([]);
    expect(await adminSees(employer, true)).toMatchObject([{ status: "DISMISSED", handledAt: expect.any(Date) }]);
  });

  it("deletes reports 12 months after they were handled, and never open ones", async () => {
    const [reporter, employer] = [await createSeeker(), await createEmployer()];
    const add = async (data: { status: "OPEN" | "RESOLVED" | "DISMISSED"; handledAt?: Date; createdAt?: Date }) =>
      (await db.report.create({ data: { reporterId: reporter.id, targetType: "JOB", jobId: (await createJob(employer)).id, reason: "SCAM", ...data } })).id;
    const now = new Date("2026-12-24T12:00:00Z");
    const [justOver, justUnder] = [new Date("2025-12-24T11:59:00Z"), new Date("2025-12-24T12:01:00Z")];
    await add({ status: "RESOLVED", handledAt: justOver });
    await add({ status: "DISMISSED", handledAt: justOver });
    const kept = [await add({ status: "RESOLVED", handledAt: justUnder }), await add({ status: "OPEN", createdAt: new Date("2024-01-01T00:00:00Z") })];
    await deleteOldReports(now);
    expect((await reportsBy(reporter)).map((row) => row.id).sort()).toEqual(kept.sort());
  });

  it("an employer reports the answer to their offer", async () => {
    const { employer, seeker, offer } = await reviewAndOffer();
    await db.jobOffer.update({ where: { id: offer.id }, data: { status: "DECLINED", reply: "Rude answer", respondedAt: new Date() } });
    expect(await report(employer, "OFFER", offer.id)).toMatchObject({ status: 204 });
    expect(await adminSees(employer)).toMatchObject([{ text: "Rude answer", responsible: { id: seeker.id } }]);
  });

  it("keeps reports when either side deletes their account", async () => {
    const { employer, seeker, review, offer } = await reviewAndOffer();
    await report(seeker, "OFFER", offer.id);
    await report(employer, "REVIEW", review.id);
    await softDeleteUser(employer.id);
    // The open offer went with the account
    expect(await adminSees(seeker)).toMatchObject([{ targetType: "OFFER", text: null, responsible: null }]);
    expect(await adminSees(employer)).toMatchObject([{ text: "Bad words", reporter: { deletedAt: expect.any(Date) } }]);
  });
});
