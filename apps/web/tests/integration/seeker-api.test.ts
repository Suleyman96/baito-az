import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import * as chatRoute from "@/app/api/v1/me/chats/[userId]/route";
import * as messagesRoute from "@/app/api/v1/me/chats/[userId]/messages/route";
import * as readRoute from "@/app/api/v1/me/chats/[userId]/read/route";
import * as reportRoute from "@/app/api/v1/me/chats/[userId]/report/route";
import * as chatsRoute from "@/app/api/v1/me/chats/route";
import * as alertRoute from "@/app/api/v1/me/job-alerts/[id]/route";
import * as alertsRoute from "@/app/api/v1/me/job-alerts/route";
import * as cancelRoute from "@/app/api/v1/me/offers/[id]/cancel/route";
import * as offersRoute from "@/app/api/v1/me/offers/route";
import * as meRoute from "@/app/api/v1/me/route";
import * as workRoute from "@/app/api/v1/me/work/route";
import { db } from "@/lib/db";
import { JOBS_PER_PAGE } from "@/server/services/hires";
import { MAX_ALERTS } from "@/server/services/job-alerts";
import { callApi, tokenOf } from "./api";
import { createApplication, createEmployer, createJob, createSeeker } from "./data";

// What the job seeker does in the app; the rules themselves are tested with their services

const HOUR = 60 * 60 * 1000;
let seeker: Awaited<ReturnType<typeof createSeeker>>;
let employer: Awaited<ReturnType<typeof createEmployer>>;
let token: string;
let employerToken: string;

beforeEach(async () => {
  await db.rateLimit.deleteMany();
  [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
  [token, employerToken] = await Promise.all([tokenOf(seeker), tokenOf(employer)]);
});
const hire = async (data: object = {}) => {
  const job = await createJob(employer, data);
  return { job, application: await createApplication(job, seeker, { status: "ACCEPTED" }) };
};
const offer = (data: object = {}) =>
  db.jobOffer.create({ data: { employerId: employer.id, workerId: seeker.id, message: "Come and work with us", status: "ACCEPTED", respondedAt: new Date(), ...data } });

describe("chats", () => {
  const write = (by: string, to: { id: string }, text: unknown, clientKey: string = randomUUID()) => callApi("sendChatMessage", messagesRoute, { token: by, params: { userId: to.id }, body: { text, clientKey } });
  const open = (by: string, other: { id: string }, query = "") => callApi("getChat", chatRoute, { token: by, params: { userId: other.id }, query });
  const list = async (by: string) => (await callApi("getChats", chatsRoute, { token: by })).json.items;
  const unread = async (by: string) => (await callApi("getMe", meRoute, { token: by })).json.unreadChats;

  it("go both ways once someone is hired, and count what is new", async () => {
    const { job } = await hire();
    expect(await list(token)).toMatchObject([{ partner: { id: employer.id, active: true }, jobTitle: job.title, unread: 0, last: null }]);
    const key = randomUUID();
    expect(await write(employerToken, seeker, "  Saat 9-da gəlin ", key)).toMatchObject({ status: 201, json: { seq: 1 } });
    expect(await write(employerToken, seeker, "Saat 9-da gəlin", key)).toMatchObject({ status: 200, json: { seq: 1 } });
    expect(await unread(token)).toBe(1);
    expect(await list(token)).toMatchObject([{ unread: 1, last: { text: "Saat 9-da gəlin", mine: false, clientKey: null } }]);

    await write(token, employer, "Oldu");
    expect((await open(token, employer)).json).toMatchObject({ jobTitle: job.title, lastSeq: 2, messages: [{ seq: 1, mine: false }, { seq: 2, mine: true, text: "Oldu" }] });
    expect((await open(token, employer, "?after=1")).json.messages).toMatchObject([{ seq: 2 }]);
    expect((await open(token, employer, "?before=2")).json.messages).toMatchObject([{ seq: 1 }]);
    // Opening it marks nothing as read
    expect(await unread(token)).toBe(1);
    expect(await callApi("readChat", readRoute, { token, params: { userId: employer.id }, body: { seq: 2 } })).toMatchObject({ status: 204 });
    expect(await unread(token)).toBe(0);
    expect(await unread(employerToken)).toBe(1);
  });

  it("are closed to people who have nothing to do with each other", async () => {
    expect(await list(token)).toEqual([]);
    expect(await open(token, employer)).toMatchObject({ status: 404 });
    expect(await write(token, employer, "Salam")).toMatchObject({ status: 409, fields: { form: "chatClosed" } });
    expect(await callApi("getChats", chatsRoute)).toMatchObject({ status: 401 });
  });

  it("refuse an empty and a too long message", async () => {
    await hire();
    expect(await write(token, employer, "  ")).toMatchObject({ status: 422, fields: { text: "messageRequired" } });
    expect(await write(token, employer, "a".repeat(4001))).toMatchObject({ status: 422, fields: { text: "chatMessageLong" } });
    expect(await write(token, employer, "Salam", "?")).toMatchObject({ status: 422 });
  });

  it("can be reported once there is something to report", async () => {
    await hire();
    const report = () => callApi("reportChat", reportRoute, { token, params: { userId: employer.id }, body: { reason: "SPAM", details: "" } });
    expect(await report()).toMatchObject({ status: 404 });
    await write(employerToken, seeker, "Something rude");
    expect(await report()).toMatchObject({ status: 204 });
    expect(await db.report.findFirst({ where: { reporterId: seeker.id } })).toMatchObject({ reportedUserId: employer.id, messageText: "Something rude" });
  });
});

describe("cancelling an offer", () => {
  const cancel = (by: string, { id }: { id: string }) => callApi("cancelOffer", cancelRoute, { token: by, params: { id } });

  it("works once, while the offer says so", async () => {
    const job = await createJob(employer);
    const accepted = await offer({ jobId: job.id });
    const old = await offer({ jobId: (await createJob(employer, { status: "COMPLETED", completedAt: new Date() })).id });
    const { json } = await callApi("getOffers", offersRoute, { token });
    expect(Object.fromEntries(json.items.map(({ id, canCancel }: { id: string; canCancel: boolean }) => [id, canCancel]))).toEqual({ [accepted.id]: true, [old.id]: false });

    expect(await cancel(token, accepted)).toMatchObject({ status: 200, json: { id: accepted.id, status: "CANCELLED", canCancel: false } });
    expect(await cancel(token, accepted)).toMatchObject({ status: 409, fields: { form: "offerClosed" } });
    expect(await cancel(token, old)).toMatchObject({ status: 409 });
    expect(await db.notification.count({ where: { userId: employer.id, type: "OFFER_CANCELLED", offerId: accepted.id } })).toBe(1);
  });

  it("is not for someone else's offer", async () => {
    const accepted = await offer();
    expect(await cancel(await tokenOf(await createSeeker()), accepted)).toMatchObject({ status: 409 });
    expect((await db.jobOffer.findUniqueOrThrow({ where: { id: accepted.id } })).status).toBe("ACCEPTED");
  });
});

describe("work", () => {
  const work = (query = "", by = token) => callApi("getWork", workRoute, { token: by, query });

  it("shows what is ahead with the contact, and agreements about no job", async () => {
    const workStart = new Date(Date.now() + 5 * HOUR);
    const { job, application } = await hire({ employmentType: "ONE_DAY", publishedAt: null, workStart, durationHours: 2, contactPhone: "+994501234567" });
    const general = await offer();
    expect((await work()).json).toMatchObject({
      currentCount: 1,
      pastCount: 0,
      nextCursor: null,
      agreements: [{ id: general.id, personId: employer.id }],
      items: [
        {
          id: application.id,
          source: "application",
          job: { id: job.id, employmentType: "ONE_DAY", open: true },
          company: { id: employer.companyId, ownerId: employer.id, isPrivatePerson: false },
          workStart: workStart.toISOString(),
          contact: { method: "PHONE", phone: "+994501234567" },
          completed: false,
          ended: false,
          canReview: false,
          reviewsFrom: new Date(workStart.getTime() + 2 * HOUR).toISOString(),
        },
      ],
    });
  });

  it("gives the past in pages, without contacts", async () => {
    for (let i = 0; i <= JOBS_PER_PAGE; i++) await hire({ status: "COMPLETED", completedAt: new Date(Date.now() - i * HOUR), contactPhone: "+994501234567" });
    const first = (await work("?view=past")).json;
    expect(first).toMatchObject({ currentCount: 0, pastCount: JOBS_PER_PAGE + 1, agreements: [] });
    expect(first.items).toHaveLength(JOBS_PER_PAGE);
    expect(first.items[0]).toMatchObject({ completed: true, contact: null, address: null, canReview: true, job: { open: false } });
    const second = (await work(`?view=past&cursor=${first.nextCursor}`)).json;
    expect(second).toMatchObject({ nextCursor: null, items: [{ completed: true }] });
    expect(first.items.map(({ id }: { id: string }) => id)).not.toContain(second.items[0].id);
    expect((await work("?view=past&cursor=9")).json.items).toEqual([]);
    expect(await work("?view=past&cursor=abc")).toMatchObject({ status: 422, fields: { cursor: "invalid" } });
  });

  it("has no one to write to once the employer is blocked, and is only for job seekers", async () => {
    await hire();
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: new Date() } });
    expect((await work()).json.items).toMatchObject([{ company: { ownerId: null }, contact: null }]);
    expect(await work("", await tokenOf(await createEmployer()))).toMatchObject({ status: 403 });
  });
});

describe("job alerts", () => {
  const list = async (by = token) => (await callApi("getJobAlerts", alertsRoute, { token: by })).json;
  const add = (district: string | null, category: string | null = null) => callApi("addJobAlert", alertsRoute, { token, body: { district, category } });
  const remove = (id: string, by = token) => callApi("deleteJobAlert", alertRoute, { token: by, params: { id } });

  it("are added once, up to the limit, and removed by their owner", async () => {
    const { json: first } = await add("qax");
    expect(await add("qax")).toMatchObject({ status: 200, json: { id: first.id } });
    expect(await list()).toEqual({ items: [{ id: first.id, district: "qax", category: null }], max: MAX_ALERTS });
    expect(await add("atlantis")).toMatchObject({ status: 422, fields: { district: "invalid" } });
    expect(await add(null, "nonsense")).toMatchObject({ status: 422, fields: { category: "invalid" } });

    const districts = await db.district.findMany({ where: { slug: { not: "qax" } }, take: MAX_ALERTS, orderBy: { id: "asc" }, select: { slug: true } });
    for (const { slug } of districts.slice(1)) expect(await add(slug)).toMatchObject({ status: 201 });
    expect(await add(districts[0].slug)).toMatchObject({ status: 409, fields: { form: "tooManyAlerts" } });

    expect(await remove(first.id, await tokenOf(await createSeeker()))).toMatchObject({ status: 404 });
    expect(await remove(first.id)).toMatchObject({ status: 204 });
    expect((await list()).items).toHaveLength(MAX_ALERTS - 1);
  });

  it("are only for job seekers", async () => {
    expect(await callApi("getJobAlerts", alertsRoute, { token: employerToken })).toMatchObject({ status: 403 });
  });
});
