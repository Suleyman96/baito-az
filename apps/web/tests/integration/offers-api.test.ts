import { describe, expect, it } from "vitest";
import * as offersRoute from "@/app/api/v1/me/offers/route";
import * as replyRoute from "@/app/api/v1/me/offers/[id]/reply/route";
import * as meRoute from "@/app/api/v1/me/route";
import { DELETED_USER_NAME } from "@/lib/auth/deleted-user";
import { db } from "@/lib/db";
import { respondToOffer, sendJobOffer } from "@/lib/job-offer-actions";
import { OFFERS_PER_DAY } from "@/lib/job-offers";
import { softDeleteUser } from "@/server/services/account-deletion";
import { callApi, tokenOf } from "./api";
import { createEmployer, createJob, createSeeker } from "./data";
import { actAs, form } from "./request";

async function createWorker(visible = true) {
  const seeker = await createSeeker();
  await db.workerProfile.create({ data: { userId: seeker.id, visible, primaryProfession: "waiter", district: "zaqatala" } });
  return seeker;
}
const offer = (employer: { id: string }, worker: { id: string }, data: object = {}) => db.jobOffer.create({ data: { employerId: employer.id, workerId: worker.id, message: "Come and work with us", ...data } });
const received = async (user: { id: string }, query = "") => callApi("getOffers", offersRoute, { token: await tokenOf(user), query });
const reply = async (user: { id: string }, id: string, body: object = { decision: "ACCEPTED", reply: "Yes" }) => callApi("replyToOffer", replyRoute, { token: await tokenOf(user), params: { id }, body });
const send = async (employer: { id: string } | null, worker: { id: string }, fields: Record<string, string> = {}) => {
  await actAs(employer);
  return sendJobOffer(worker.id, undefined, form({ message: "Come and work with us", ...fields }));
};

describe("GET /me/offers", () => {
  it("shows only the job seeker's own offers, newest first, and marks only the returned ones as seen", async () => {
    const [employer, worker, other] = [await createEmployer(), await createWorker(), await createWorker()];
    const job = await createJob(employer);
    const offers = [];
    for (let i = 0; i < 3; i++) offers.push(await offer(employer, worker, { createdAt: new Date(Date.now() - i * 1000), jobId: i === 0 ? job.id : null }));
    await offer(employer, other);

    const first = (await received(worker, "?limit=2")).json;
    expect(first.items.map(({ id, isNew }: { id: string; isNew: boolean }) => [id, isNew])).toEqual([[offers[0].id, true], [offers[1].id, true]]);
    expect(first.items[0].job).toMatchObject({ id: job.id });
    expect(first.items[0].employer).toEqual({ id: employer.id, name: employer.name, avatar: null, company: { id: employer.companyId, name: expect.any(String) } });
    expect((await callApi("getMe", meRoute, { token: await tokenOf(worker) })).json.unseenOffers).toBe(1);
    const second = (await received(worker, `?limit=2&cursor=${first.nextCursor}`)).json;
    expect(second).toMatchObject({ items: [{ id: offers[2].id, isNew: true }], nextCursor: null });
    expect((await received(worker)).json.items.every(({ isNew }: { isNew: boolean }) => !isNew)).toBe(true);
    expect((await db.jobOffer.findFirstOrThrow({ where: { workerId: other.id } })).seenAt).toBeNull();
  });

  it("is only for job seekers", async () => {
    expect(await callApi("getOffers", offersRoute)).toMatchObject({ status: 401 });
    expect(await received(await createEmployer())).toMatchObject({ status: 403 });
  });

  it("does not show the name of a private person who deleted their account", async () => {
    const [employer, worker] = [await createEmployer({ privatePerson: true }), await createWorker()];
    await offer(employer, worker, { status: "ACCEPTED", respondedAt: new Date() });
    await offer(employer, worker);
    await softDeleteUser(employer.id);
    const { json } = await received(worker);
    expect(json.items).toHaveLength(1);
    expect(json.items[0].employer).toMatchObject({ name: DELETED_USER_NAME, company: null });
    expect(JSON.stringify(json)).not.toContain(employer.name);
  });
});

describe("answering an offer", () => {
  it("waits while the employer is blocked: not shown, not counted and not answered", async () => {
    const [employer, worker] = [await createEmployer(), await createWorker()];
    const open = await offer(employer, worker);
    const answered = await offer(employer, worker, { status: "ACCEPTED", respondedAt: new Date(), seenAt: new Date() });
    const block = (blockedAt: Date | null) => db.user.update({ where: { id: employer.id }, data: { blockedAt } });
    const unseen = async () => (await callApi("getMe", meRoute, { token: await tokenOf(worker) })).json.unseenOffers;
    await block(new Date());
    expect(await unseen()).toBe(0);
    expect((await received(worker)).json.items.map(({ id }: { id: string }) => id)).toEqual([answered.id]);
    expect(await reply(worker, open.id)).toMatchObject({ status: 409, fields: { form: "offerClosed" } });
    await block(null);
    expect(await unseen()).toBe(1);
    expect(await reply(worker, open.id)).toMatchObject({ status: 200 });
  });

  it("works once, and only for its recipient", async () => {
    const [employer, worker, stranger] = [await createEmployer(), await createWorker(), await createWorker()];
    const { id } = await offer(employer, worker);
    expect(await reply(stranger, id)).toMatchObject({ status: 404 });
    expect(await reply(employer, id)).toMatchObject({ status: 403 });
    expect(await reply(worker, id)).toMatchObject({ status: 200, json: { status: "ACCEPTED", reply: "Yes", isNew: false } });
    expect(await reply(worker, id, { decision: "DECLINED" })).toMatchObject({ status: 409, fields: { form: "offerClosed" } });
    await actAs(worker);
    expect(await respondToOffer(id, undefined, form({ decision: "DECLINED" }))).toMatchObject({ errors: { form: "offerClosed" } });
    expect(await db.jobOffer.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "ACCEPTED", reply: "Yes" });
  });
});

describe("sending an offer on the website", () => {
  it("is for employers, to visible job seekers, about their own open jobs", async () => {
    const [employer, rival, worker, hidden, blocked] = [await createEmployer(), await createEmployer(), await createWorker(), await createWorker(false), await createWorker()];
    await db.user.update({ where: { id: blocked.id }, data: { blockedAt: new Date() } });
    const theirs = await createJob(rival);
    expect((await send(null, worker))?.errors).toEqual({ form: "loginRequired" });
    expect((await send(worker, worker))?.errors).toEqual({ form: "ownProfile" });
    expect((await send(await createSeeker(), worker, { message: "" }))?.errors).toEqual({ form: "employersOnly" });
    expect((await send(employer, hidden))?.errors).toEqual({ form: "notAvailable" });
    expect((await send(employer, blocked))?.errors).toEqual({ form: "notAvailable" });
    expect((await send(employer, worker, { jobId: theirs.id }))?.errors).toEqual({ jobId: "jobInvalid" });
    expect(await send(employer, worker)).toEqual({ errors: {}, values: {}, sent: true });
    expect((await send(employer, worker))?.errors).toEqual({ form: "alreadySent" });
  });

  it("stops at the daily limit", async () => {
    const [employer, worker] = [await createEmployer(), await createWorker()];
    await db.jobOffer.createMany({ data: Array.from({ length: OFFERS_PER_DAY }, () => ({ employerId: employer.id, workerId: worker.id, message: "Hello there", status: "DECLINED" as const, respondedAt: new Date() })) });
    expect((await send(employer, worker))?.errors).toEqual({ form: "tooMany" });
  });
});
