import { describe, expect, it } from "vitest";
import * as myReviewsRoute from "@/app/api/v1/me/reviews/route";
import * as reviewsRoute from "@/app/api/v1/reviews/route";
import { DELETED_USER_NAME } from "@/lib/auth/deleted-user";
import { db } from "@/lib/db";
import { submitReview } from "@/lib/review-actions";
import { softDeleteUser } from "@/server/services/account-deletion";
import { callApi, tokenOf } from "./api";
import { createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs, form } from "./request";

async function completedJob({ privatePerson = false } = {}) {
  const [employer, seeker] = [await createEmployer({ privatePerson }), await createSeeker()];
  const job = await createJob(employer, { status: "COMPLETED", completedAt: new Date() });
  await createApplication(job, seeker, { status: "ACCEPTED" });
  return { employer, seeker, job };
}
const write = async (author: { id: string }, job: { id: string }, subject: { id: string }, data: object = {}) =>
  callApi("createReview", reviewsRoute, { token: await tokenOf(author), body: { jobId: job.id, subjectId: subject.id, rating: 5, comment: "Very good work", ...data } });
const mine = async (user: { id: string }) => (await callApi("getMyReviews", myReviewsRoute, { token: await tokenOf(user) })).json;

describe("reviews", () => {
  it("are written once by each side of a completed job", async () => {
    const { employer, seeker, job } = await completedJob();
    expect(await mine(seeker)).toMatchObject({ pending: [{ job: { id: job.id }, subject: { id: employer.id, company: { id: employer.companyId } } }], received: [], written: [] });
    expect(await write(seeker, job, employer)).toMatchObject({ status: 201, json: { rating: 5, jobTitle: job.title, subject: { id: employer.id } } });
    expect(await write(seeker, job, employer)).toMatchObject({ status: 409, fields: { form: "alreadyReviewed" } });
    expect(await write(employer, job, seeker, { rating: 4 })).toMatchObject({ status: 201 });
    expect(await mine(seeker)).toMatchObject({ rating: { average: 4, count: 1 }, pending: [], received: [{ author: { id: employer.id } }], written: [{ subject: { id: employer.id } }] });
  });

  it("are refused for strangers, oneself, unfinished jobs and wrong input", async () => {
    const { employer, seeker, job } = await completedJob();
    const [stranger, open] = [await createSeeker(), await createJob(employer)];
    await createApplication(open, seeker, { status: "ACCEPTED" });
    expect(await callApi("createReview", reviewsRoute, { body: {} })).toMatchObject({ status: 401 });
    expect(await write(stranger, job, employer)).toMatchObject({ status: 403, fields: { form: "notParticipant" } });
    expect(await write(employer, job, stranger)).toMatchObject({ status: 403, fields: { form: "notParticipant" } });
    expect(await write(seeker, job, seeker)).toMatchObject({ status: 403, fields: { form: "selfReview" } });
    expect(await write(seeker, open, employer)).toMatchObject({ status: 409, fields: { form: "notCompleted" } });
    expect(await write(seeker, job, employer, { rating: 6 })).toMatchObject({ status: 422 });
    expect(await db.review.count({ where: { jobId: { in: [job.id, open.id] } } })).toBe(0);
  });

  it("open without the employer: after a one-day job, also for a worker who accepted an offer, and a week after other hires", async () => {
    const [employer, seeker] = [await createEmployer(), await createSeeker()];
    const ago = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);
    const oneDay = (hours: number) => createJob(employer, { employmentType: "ONE_DAY", publishedAt: null, workStart: ago(hours), durationHours: 2 });
    const offer = (job: { id: string }) =>
      db.jobOffer.create({ data: { employerId: employer.id, workerId: seeker.id, jobId: job.id, message: "Come and work with us", status: "ACCEPTED", respondedAt: ago(48) } });
    const [applied, offered, ahead, monthly, fresh] = [await oneDay(3), await oneDay(5), await oneDay(-5), await createJob(employer), await createJob(employer)];
    await createApplication(applied, seeker, { status: "ACCEPTED" });
    await offer(offered);
    await offer(ahead);
    await createApplication(monthly, seeker, { status: "ACCEPTED", updatedAt: ago(7 * 24 + 1) });
    await createApplication(fresh, seeker, { status: "ACCEPTED" });

    for (const [author, subject] of [[seeker, employer], [employer, seeker]]) {
      const pending = (await mine(author)).pending.map(({ job }: { job: { id: string } }) => job.id);
      expect(new Set(pending)).toEqual(new Set([applied.id, offered.id, monthly.id]));
      for (const job of [applied, offered, monthly]) expect(await write(author, job, subject)).toMatchObject({ status: 201 });
      for (const job of [ahead, fresh]) expect(await write(author, job, subject)).toMatchObject({ status: 409, fields: { form: "notCompleted" } });
      expect((await mine(author)).pending).toEqual([]);
    }
  });

  it("tell the website the same, and who may not review before what is wrong with the text", async () => {
    const { employer, seeker, job } = await completedJob();
    await actAs(await createSeeker());
    expect(await submitReview(job.id, employer.id, undefined, form({ rating: "", comment: "" }))).toEqual({ error: "notParticipant", values: { rating: "", comment: "" } });
    await actAs(seeker);
    expect((await submitReview(job.id, employer.id, undefined, form({ rating: "", comment: "Very good work" })))?.error).toBeDefined();
    const fields = { rating: "5", comment: "Very good work" };
    expect(await submitReview(job.id, employer.id, undefined, form(fields))).toEqual({ saved: true });
    expect(await submitReview(job.id, employer.id, undefined, form(fields))).toEqual({ error: "alreadyReviewed" });
  });

  it("stay after an account is deleted, without its name", async () => {
    const { employer, seeker, job } = await completedJob({ privatePerson: true });
    await write(employer, job, seeker);
    await write(seeker, job, employer);
    await softDeleteUser(employer.id);
    const reviews = await mine(seeker);
    expect(reviews).toMatchObject({ received: [{ author: { name: DELETED_USER_NAME, company: null, avatar: null } }], written: [{ subject: { name: DELETED_USER_NAME, company: null } }] });
    expect(JSON.stringify(reviews)).not.toContain(employer.name);
  });
});
