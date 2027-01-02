import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as archiveJobs } from "@/app/api/cron/archive-jobs/route";
import * as logoutRoute from "@/app/api/v1/auth/logout/route";
import * as applyRoute from "@/app/api/v1/jobs/[id]/applications/route";
import * as withdrawRoute from "@/app/api/v1/me/applications/[id]/withdraw/route";
import * as notificationsRoute from "@/app/api/v1/me/notifications/route";
import * as readRoute from "@/app/api/v1/me/notifications/read/route";
import * as offersRoute from "@/app/api/v1/me/offers/route";
import * as replyRoute from "@/app/api/v1/me/offers/[id]/reply/route";
import * as tokenRoute from "@/app/api/v1/me/push-token/route";
import * as meRoute from "@/app/api/v1/me/route";
import * as sessionRoute from "@/app/api/v1/me/sessions/[id]/route";
import type { DevicePushToken } from "@/generated/prisma/client";
import { updateApplicationStatus } from "@/lib/application-actions";
import { getUnseenAnswerCount, markAnswersSeen } from "@/lib/application-queries";
import { DELETED_USER_NAME } from "@/lib/auth/deleted-user";
import { db } from "@/lib/db";
import { setUserBlocked } from "@/lib/job-actions";
import { archiveExpiredJobs } from "@/lib/job-archive";
import { sendJobOffer } from "@/lib/job-offer-actions";
import { getUnseenOfferCount, markOffersSeen } from "@/lib/job-offer-queries";
import { notificationKey } from "@/lib/notification-key";
import { DEVICE_GONE, type PushMessage, type PushReceipt, type PushTicketResult } from "@/server/push/types";
import { softDeleteUser } from "@/server/services/account-deletion";
import { setApplicationStatus } from "@/server/services/applications";
import { replyToOffer } from "@/server/services/offers";
import { checkPushReceipts, sendPush } from "@/server/services/push";
import { callApi, tokenOf } from "./api";
import { createAdmin, createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs, afterResponse, form } from "./request";

vi.setConfig({ testTimeout: 20_000 });

// Never Expo: this one only remembers what it was given
const fake = vi.hoisted(() => ({
  configured: true,
  sent: [] as PushMessage[],
  answer: null as null | ((messages: PushMessage[]) => PushTicketResult[]),
  receiptOf: new Map<string, PushReceipt>(),
}));
vi.mock("@/server/push/sender", () => ({
  pushSender: {
    get configured() { return fake.configured; },
    send: async (messages: PushMessage[]) => {
      fake.sent.push(...messages);
      return fake.answer ? fake.answer(messages) : messages.map(() => ({ id: crypto.randomUUID() }));
    },
    receipts: async (ids: string[]) => new Map(ids.flatMap((id) => (fake.receiptOf.has(id) ? [[id, fake.receiptOf.get(id)!]] : []))),
  },
}));

const newPushToken = () => `ExponentPushToken[${randomUUID()}]`;
const register = (token: string | undefined, pushToken: string, locale = "en") => callApi("setPushToken", tokenRoute, { token, body: { token: pushToken, platform: "ANDROID", locale } });
const list = (token: string | undefined, query = "") => callApi("getNotifications", notificationsRoute, { token, query });
const read = (token: string | undefined, body: unknown) => callApi("readNotifications", readRoute, { token, body });
const answered = async () => void (await Promise.all(afterResponse));
const pushTokensOf = (user: { id: string }): Promise<DevicePushToken[]> => db.devicePushToken.findMany({ where: { userId: user.id } });
const pushedTo = (pushToken: string) => fake.sent.filter(({ to }) => to === pushToken);
const sessionsOf = (user: { id: string }) => db.session.findMany({ where: { userId: user.id } });

async function createWorker() {
  const worker = await createSeeker();
  await db.workerProfile.create({ data: { userId: worker.id, visible: true, primaryProfession: "waiter", district: "zaqatala" } });
  return worker;
}
/** A login of the app with a push token */
async function phoneOf(user: { id: string }, locale = "en") {
  const [token, pushToken] = [await tokenOf(user), newPushToken()];
  expect((await register(token, pushToken, locale)).status).toBe(204);
  return { token, pushToken };
}
async function answer(employer: { id: string }, id: string, status: string) {
  await actAs(employer);
  await updateApplicationStatus(form({ id, status }));
  await answered();
}
async function offer(from: { id: string }, worker: { id: string }, fields: Record<string, string> = {}) {
  await actAs(from);
  expect(await sendJobOffer(worker.id, undefined, form({ message: "Come and work with us", ...fields }))).toMatchObject({ sent: true });
  await answered();
}

let seeker: Awaited<ReturnType<typeof createWorker>>;
let employer: Awaited<ReturnType<typeof createEmployer>>;
let job: Awaited<ReturnType<typeof createJob>>;

beforeEach(async () => {
  Object.assign(fake, { configured: true, sent: [], answer: null, receiptOf: new Map() });
  [seeker, employer] = await Promise.all([createWorker(), createEmployer()]);
  job = await createJob(employer);
});

describe("what people are told", () => {
  it("the job seeker hears about the employer's answer, once per change and only the newest", async () => {
    const application = await createApplication(job, seeker);
    const { token, pushToken } = await phoneOf(seeker);

    await answer(employer, application.id, "REVIEWED");
    await answer(employer, application.id, "ACCEPTED");
    await answer(employer, application.id, "ACCEPTED");
    const company = await db.company.findUniqueOrThrow({ where: { id: employer.companyId } });
    const { json } = await list(token);
    expect(json).toMatchObject({
      unreadCount: 1,
      items: [{ type: "APPLICATION_STATUS", read: false, actorName: company.name, job: { id: job.id, title: job.title }, application: { id: application.id, status: "ACCEPTED" }, offer: null }],
    });
    expect(pushedTo(pushToken).map(({ title }) => title)).toEqual(["Your application was reviewed", "Your application was accepted"]);
    expect(pushedTo(pushToken)[1].data).toEqual({ notificationId: json.items[0].id, type: "APPLICATION_STATUS", applicationId: application.id });
    expect(pushedTo(pushToken)[1].threadId).toBe(json.items[0].id);

    // No, and yes again: that is news
    await answer(employer, application.id, "REJECTED");
    await answer(employer, application.id, "ACCEPTED");
    expect(pushedTo(pushToken)).toHaveLength(4);
    await answer(employer, application.id, "NEW");
    expect((await list(token)).json.items).toEqual([]);
    expect(pushedTo(pushToken)).toHaveLength(4);
  });

  it("no answer from someone else's employer reaches the job seeker", async () => {
    const application = await createApplication(job, seeker);
    await answer(await createEmployer(), application.id, "ACCEPTED");
    expect(await db.notification.count({ where: { userId: seeker.id } })).toBe(0);
  });

  it("the employer hears about applications and withdrawals", async () => {
    const [phone, seekerToken] = [await phoneOf(employer), await tokenOf(seeker)];
    const { json: application } = await callApi("apply", applyRoute, { token: seekerToken, params: { id: job.id }, body: { message: "Call me: 050 123 45 67" } });
    await answered();
    await callApi("withdrawApplication", withdrawRoute, { token: seekerToken, params: { id: application.id } });
    await answered();
    const { json } = await list(phone.token);
    expect(json.items).toMatchObject([
      { type: "APPLICATION_WITHDRAWN", read: false, actorName: seeker.name, application: { status: "WITHDRAWN" } },
      { type: "NEW_APPLICATION", read: true, actorName: seeker.name },
    ]);
    expect(pushedTo(phone.pushToken).map(({ title }) => title)).toEqual(["New application", "Application withdrawn"]);
    expect(JSON.stringify([json, fake.sent])).not.toContain("050 123");
  });

  it("both sides hear about offers and replies, with or without a job", async () => {
    const [worker, boss] = [await phoneOf(seeker, "ru"), await phoneOf(employer, "ja")];
    const reply = (id: string) => callApi("replyToOffer", replyRoute, { token: worker.token, params: { id }, body: { decision: "ACCEPTED", reply: "My secret reply" } });
    await offer(employer, seeker, { message: "My secret message" });
    const [{ offer: first }] = (await list(worker.token)).json.items;
    expect((await reply(first.id)).status).toBe(200);
    await offer(employer, seeker, { message: "My secret message", jobId: job.id });
    const offers = (await list(worker.token)).json.items;
    expect(offers).toMatchObject([
      { type: "NEW_OFFER", job: { id: job.id }, offer: { status: "PENDING" }, application: null },
      { type: "NEW_OFFER", job: null, offer: { id: first.id, status: "ACCEPTED" } },
    ]);
    expect((await reply(offers[0].offer.id)).status).toBe(200);
    expect(await reply(offers[0].offer.id)).toMatchObject({ status: 409 });
    await answered();
    expect((await list(boss.token)).json.items).toMatchObject([{ type: "OFFER_REPLY", actorName: seeker.name, job: { id: job.id }, offer: { status: "ACCEPTED" } }, { type: "OFFER_REPLY", job: null }]);
    // Each phone in its own language
    expect(pushedTo(worker.pushToken).map(({ title }) => title)).toEqual(["Новое предложение работы", "Новое предложение работы"]);
    expect(pushedTo(boss.pushToken)).toMatchObject([{ body: "送信した仕事のオファーに返答がありました。" }, { title: "オファーへの返答", body: `求人「${job.title}」のオファーに返答がありました。` }]);
    expect(JSON.stringify([offers, (await list(boss.token)).json, fake.sent])).not.toContain("secret");
  });

  it("the employer hears once that a job was archived, and again after it was reactivated", async () => {
    const { token, pushToken } = await phoneOf(employer);
    vi.stubEnv("CRON_SECRET", "test-secret");
    const run = () => archiveJobs(new Request("http://test/", { headers: { Authorization: "Bearer test-secret" } }));
    const expire = () => db.job.update({ where: { id: job.id }, data: { status: "ACTIVE", expiresAt: new Date(Date.now() - 1000) } });
    await expire();
    expect((await run()).status).toBe(200);
    await run();
    expect((await list(token)).json.items).toMatchObject([{ type: "JOB_ARCHIVED", actorName: null, job: { id: job.id, title: job.title }, application: null, offer: null }]);
    expect(pushedTo(pushToken)).toMatchObject([{ title: "Job archived", data: { type: "JOB_ARCHIVED", jobId: job.id } }]);
    await expire();
    await run();
    expect((await list(token)).json.items).toHaveLength(2);
    expect(pushedTo(pushToken)).toHaveLength(2);
    vi.unstubAllEnvs();
  });

  it("never says anything private about a private person", async () => {
    const person = await createEmployer({ privatePerson: true });
    await db.company.update({ where: { id: person.companyId }, data: { address: "Gizli küçə 7", phone: "+994501234567" } });
    const application = await createApplication(await createJob(person), seeker, { message: "Hidden message" });
    const { token } = await phoneOf(seeker);
    await answer(person, application.id, "ACCEPTED");
    const text = JSON.stringify([(await list(token)).json, fake.sent]);
    expect(text).toContain(application.id);
    for (const secret of ["Gizli", "994501234567", "Hidden", person.email, seeker.email]) expect(text).not.toContain(secret);
    // The name is in the list, not on the locked screen
    expect(JSON.stringify(fake.sent)).not.toContain(person.name);
    await softDeleteUser(person.id);
    expect((await list(token)).json.items[0].actorName).toBe(DELETED_USER_NAME);
  });

  it("the database refuses a notification about the wrong thing", async () => {
    const application = await createApplication(job, seeker);
    const add = (data: object) => db.notification.create({ data: { userId: employer.id, sendKey: randomUUID(), type: "JOB_ARCHIVED", ...data } });
    await expect(add({})).rejects.toThrow();
    await expect(add({ applicationId: application.id })).rejects.toThrow();
    await expect(add({ jobId: job.id, applicationId: application.id })).rejects.toThrow();
    await expect(add({ type: "NEW_APPLICATION", jobId: job.id })).rejects.toThrow();
  });
});

describe("the list", () => {
  const add = (user: { id: string }, age = 0) => db.notification.create({ data: { type: "JOB_ARCHIVED", sendKey: randomUUID(), jobId: job.id, userId: user.id, createdAt: new Date(Date.now() - age * 1000) } });

  it("needs a login", async () => {
    expect((await list(undefined)).status).toBe(401);
    expect((await read(undefined, { all: true })).status).toBe(401);
    expect((await register(undefined, newPushToken())).status).toBe(401);
  });

  it("has only the user's own notifications, newest first, in pages", async () => {
    const token = await tokenOf(employer);
    const mine = [await add(employer, 0), await add(employer, 1), await add(employer, 2)];
    await add(await createEmployer());
    const first = (await list(token, "?limit=2")).json;
    expect(first.items.map(({ id }: { id: string }) => id)).toEqual([mine[0].id, mine[1].id]);
    const second = (await list(token, `?limit=2&cursor=${first.nextCursor}`)).json;
    expect(second).toMatchObject({ items: [{ id: mine[2].id }], nextCursor: null, unreadCount: 3 });
    expect((await list(token, "?cursor=wrong")).status).toBe(422);
    expect((await list(await tokenOf(await createAdmin()))).status).toBe(401);
    expect((await list(await tokenOf(await createEmployer()))).json).toEqual({ items: [], nextCursor: null, unreadCount: 0 });
  });

  it("marks some or all as read, never someone else's", async () => {
    const [token, other] = [await tokenOf(employer), await createEmployer()];
    const [a, , theirs] = [await add(employer), await add(employer), await add(other)];
    expect((await read(token, { ids: [a.id, theirs.id, "nothing"] })).json).toEqual({ unreadCount: 1 });
    const readAt = async () => (await db.notification.findUniqueOrThrow({ where: { id: a.id } })).readAt;
    const before = await readAt();
    expect((await read(token, { all: true })).json).toEqual({ unreadCount: 0 });
    expect(await readAt()).toEqual(before);
    expect((await callApi("getMe", meRoute, { token })).json.unreadNotifications).toBe(0);
    expect((await list(await tokenOf(other))).json.unreadCount).toBe(1);
    for (const body of [{}, { ids: [] }, { all: false }]) expect((await read(token, body)).status).toBe(422);
  });

  it("marks offers and their answers as seen together with their notifications, and nobody else's", async () => {
    const [token, other] = [await tokenOf(seeker), await createWorker()];
    await offer(employer, seeker);
    await offer(await createEmployer(), seeker);
    await offer(employer, other);
    const [newest] = (await list(token)).json.items;
    await read(token, { ids: [newest.id] });
    expect(await getUnseenOfferCount(seeker.id, "SEEKER")).toBe(1);
    const { id } = await db.jobOffer.findFirstOrThrow({ where: { workerId: seeker.id, employerId: employer.id } });
    await replyToOffer(seeker, id, { status: "ACCEPTED", reply: null });
    await read(token, { all: true });
    expect(await getUnseenOfferCount(seeker.id, "SEEKER")).toBe(0);
    expect(await getUnseenOfferCount(other.id, "SEEKER")).toBe(1);
    expect(await getUnseenOfferCount(employer.id, "EMPLOYER")).toBe(1);
    await read(await tokenOf(employer), { all: true });
    expect(await getUnseenOfferCount(employer.id, "EMPLOYER")).toBe(0);
  });

  it("becomes read where the matter itself is seen", async () => {
    const token = await tokenOf(seeker);
    const unread = async () => (await list(token)).json.unreadCount;
    const application = await createApplication(job, seeker);
    await answer(employer, application.id, "ACCEPTED");
    await offer(employer, seeker);
    expect(await unread()).toBe(2);
    await markAnswersSeen(seeker.id);
    expect(await unread()).toBe(1);
    await callApi("getOffers", offersRoute, { token });
    expect(await unread()).toBe(0);
    await offer(await createEmployer(), seeker);
    await markOffersSeen(seeker.id, "EMPLOYER");
    expect(await unread()).toBe(1);
    await markOffersSeen(seeker.id, "SEEKER");
    expect(await unread()).toBe(0);
  });

  it("counts a job seeker's new answers until they open their applications", async () => {
    const [second, stranger] = [await createJob(employer), await createSeeker()];
    const applications = [await createApplication(job, seeker), await createApplication(second, seeker)];
    await createApplication(job, stranger);
    await offer(employer, seeker);
    // An offer is counted elsewhere
    expect(await getUnseenAnswerCount(seeker.id)).toBe(0);
    for (const { id } of applications) await answer(employer, id, "REVIEWED");
    // Only the newest answer to an application counts
    await answer(employer, applications[0].id, "ACCEPTED");
    expect(await getUnseenAnswerCount(seeker.id)).toBe(2);
    expect(await getUnseenAnswerCount(stranger.id)).toBe(0);
    expect(await markAnswersSeen(stranger.id)).toBe(0);
    expect(await markAnswersSeen(seeker.id)).toBe(2);
    expect(await getUnseenAnswerCount(seeker.id)).toBe(0);
    expect(await markAnswersSeen(seeker.id)).toBe(0);
    await answer(employer, applications[1].id, "REJECTED");
    expect(await getUnseenAnswerCount(seeker.id)).toBe(1);
  });

  it("goes with the account", async () => {
    await add(employer);
    await softDeleteUser(employer.id);
    expect(await db.notification.count({ where: { userId: employer.id } })).toBe(0);
  });
});

describe("push tokens", () => {
  it("belong to one login each, and the newest wins", async () => {
    const [first, second] = [await phoneOf(seeker), await phoneOf(seeker)];
    // The token was renewed
    const renewed = newPushToken();
    await register(first.token, renewed, "ru");
    await register(first.token, renewed, "ja");
    expect((await pushTokensOf(seeker)).map(({ token, locale }) => `${token} ${locale}`).sort()).toEqual([`${renewed} ja`, `${second.pushToken} en`].sort());
    // Someone else logged in on the same phone
    expect((await register(await tokenOf(employer), renewed)).status).toBe(204);
    expect((await pushTokensOf(seeker)).map(({ token }) => token)).toEqual([second.pushToken]);
    expect((await pushTokensOf(employer)).map(({ token }) => token)).toEqual([renewed]);
    expect((await register(first.token, "no-token")).status).toBe(422);
  });

  it("go with the login: logout, removed device, blocking and account deletion", async () => {
    const application = await createApplication(job, seeker);
    const send = async (status: "REVIEWED" | "ACCEPTED" | "REJECTED") => {
      await setApplicationStatus(employer, application.id, status);
      fake.sent = [];
      await sendPush({ sendKey: notificationKey.applicationStatus(application.id, status) });
      return fake.sent.map(({ to }) => to).sort();
    };
    const [a, b, c] = [await phoneOf(seeker), await phoneOf(seeker), await phoneOf(seeker)];
    expect(await send("REVIEWED")).toEqual([a.pushToken, b.pushToken, c.pushToken].sort());
    await callApi("logout", logoutRoute, { token: a.token });
    const { sessionId } = await db.devicePushToken.findUniqueOrThrow({ where: { token: b.pushToken } });
    expect((await callApi("deleteSession", sessionRoute, { token: c.token, params: { id: sessionId } })).status).toBe(204);
    expect(await send("ACCEPTED")).toEqual([c.pushToken]);

    await actAs(await createAdmin());
    await setUserBlocked(form({ id: seeker.id, block: "1" }));
    expect(await pushTokensOf(seeker)).toEqual([]);
    expect(await send("REJECTED")).toEqual([]);

    await phoneOf(employer);
    await softDeleteUser(employer.id);
    expect(await pushTokensOf(employer)).toEqual([]);
  });

  it("of an ended login, a blocked user or an admin get nothing even while they still exist", async () => {
    const application = await createApplication(job, seeker);
    await phoneOf(seeker);
    await db.session.updateMany({ where: { userId: seeker.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await answer(employer, application.id, "REVIEWED");
    await db.session.updateMany({ where: { userId: seeker.id }, data: { expiresAt: new Date(Date.now() + 100_000) } });
    await db.user.update({ where: { id: seeker.id }, data: { blockedAt: new Date() } });
    await answer(employer, application.id, "ACCEPTED");
    // Admins have no app: a phone from before they became one stays silent
    await db.user.update({ where: { id: seeker.id }, data: { blockedAt: null, role: "ADMIN" } });
    await answer(employer, application.id, "REJECTED");
    expect(fake.sent).toEqual([]);
  });
});

describe("sending", () => {
  it("is off unless configured; the list still has everything", async () => {
    fake.configured = false;
    const application = await createApplication(job, seeker);
    const { token } = await phoneOf(seeker);
    await answer(employer, application.id, "ACCEPTED");
    expect(fake.sent).toEqual([]);
    expect((await list(token)).json.unreadCount).toBe(1);
  });

  it("does not disturb anything when it fails, and logs no token", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    fake.answer = () => { throw new Error("Expo send 503: no data"); };
    const application = await createApplication(job, seeker);
    const { token, pushToken } = await phoneOf(seeker);
    await answer(employer, application.id, "ACCEPTED");
    expect((await list(token)).json.items).toHaveLength(1);
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain(pushToken);
    // Not repeated: it may have arrived
    fake.answer = null;
    fake.sent = [];
    await sendPush({ sendKey: notificationKey.applicationStatus(application.id, "ACCEPTED") });
    expect(fake.sent).toEqual([]);
    log.mockRestore();
  });

  it("forgets the token of a phone that is gone, at once or by its receipt", async () => {
    const application = await createApplication(job, seeker);
    const [a, b, c] = [await phoneOf(seeker), await phoneOf(seeker), await phoneOf(seeker)];
    fake.answer = (messages) => messages.map(({ to }) => (to === a.pushToken ? { error: DEVICE_GONE } : { id: `ticket ${to}` }));
    await answer(employer, application.id, "ACCEPTED");
    const left = async () => (await pushTokensOf(seeker)).map(({ token }) => token).sort();
    expect(await left()).toEqual([b.pushToken, c.pushToken].sort());

    for (const { pushToken } of [b, c]) fake.receiptOf.set(`ticket ${pushToken}`, { error: DEVICE_GONE });
    await checkPushReceipts();
    expect(await left()).toHaveLength(2); // Too early to ask
    const later = new Date(Date.now() + 20 * 60 * 1000);
    await db.devicePushToken.update({ where: { token: c.pushToken }, data: { updatedAt: later } }); // Registered again since
    await checkPushReceipts(later);
    expect(await left()).toEqual([c.pushToken]);
    expect(await db.pushTicket.count({ where: { token: { in: [b.pushToken, c.pushToken] } } })).toBe(0);
  });
});

describe("at the same moment", () => {
  it("answers leave one notification, which says what the application says", async () => {
    const application = await createApplication(job, seeker);
    for (let round = 0; round < 5; round++) {
      await Promise.all((["ACCEPTED", "REJECTED", "REVIEWED", "ACCEPTED"] as const).map((status) => setApplicationStatus(employer, application.id, status)));
      const [{ status }, notifications] = [await db.application.findUniqueOrThrow({ where: { id: application.id } }), await db.notification.findMany({ where: { applicationId: application.id } })];
      expect(notifications.map(({ sendKey }) => sendKey)).toEqual([notificationKey.applicationStatus(application.id, status)]);
    }
  });

  it("an answer and a withdrawal leave no answer to a withdrawn application", async () => {
    const token = await tokenOf(seeker);
    for (let round = 0; round < 5; round++) {
      const application = await createApplication(await createJob(employer), seeker);
      await Promise.all([setApplicationStatus(employer, application.id, "ACCEPTED"), callApi("withdrawApplication", withdrawRoute, { token, params: { id: application.id } })]);
      expect(await db.notification.count({ where: { applicationId: application.id, type: "APPLICATION_STATUS" } })).toBe(0);
    }
    await answered();
  });

  it("replies, archiving and sending happen once", async () => {
    const boss = await phoneOf(employer);
    const offer = await db.jobOffer.create({ data: { employerId: employer.id, workerId: seeker.id, message: "Come and work with us" } });
    const viewer = { id: seeker.id, role: "SEEKER" as const };
    const replies = await Promise.all((["ACCEPTED", "DECLINED"] as const).map((status) => replyToOffer(viewer, offer.id, { status, reply: null })));
    expect(replies.filter(({ ok }) => ok)).toHaveLength(1);
    await db.job.update({ where: { id: job.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await Promise.all([archiveExpiredJobs(), archiveExpiredJobs()]);
    expect(await db.notification.count({ where: { userId: employer.id } })).toBe(2);
    await Promise.all([1, 2, 3].flatMap(() => [sendPush({ sendKey: notificationKey.offerReply(offer.id) }), sendPush({ type: "JOB_ARCHIVED" })]));
    expect(pushedTo(boss.pushToken)).toHaveLength(2);
  });

  it("registering the same phone for two logins leaves it with one, and a login with one token", async () => {
    const [mine, theirs] = [await tokenOf(seeker), await tokenOf(employer)];
    for (let round = 0; round < 5; round++) {
      const [shared, other] = [newPushToken(), newPushToken()];
      const results = await Promise.all([register(mine, shared), register(theirs, shared), register(mine, other), register(mine, shared)]);
      expect(results.map(({ status }) => status)).toEqual([204, 204, 204, 204]);
      expect(await db.devicePushToken.count({ where: { token: shared } })).toBeLessThanOrEqual(1);
      expect((await pushTokensOf(seeker)).length).toBeLessThanOrEqual(1);
      expect((await pushTokensOf(employer)).length).toBeLessThanOrEqual(1);
    }
  });

  it("a logout while the phone registers leaves no token behind", async () => {
    for (let round = 0; round < 5; round++) {
      const token = await tokenOf(seeker);
      const [registered] = await Promise.all([register(token, newPushToken()), callApi("logout", logoutRoute, { token })]);
      expect([204, 401]).toContain(registered.status);
      expect(await pushTokensOf(seeker)).toEqual([]);
      expect(await sessionsOf(seeker)).toEqual([]);
    }
  });
});
