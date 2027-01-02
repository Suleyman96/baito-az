import { beforeEach, describe, expect, it } from "vitest";
import * as locationsRoute from "@/app/api/v1/districts/[slug]/locations/route";
import * as chatsRoute from "@/app/api/v1/me/chats/route";
import * as messagesRoute from "@/app/api/v1/me/chats/[userId]/messages/route";
import * as avatarRoute from "@/app/api/v1/me/avatar/route";
import * as companyRoute from "@/app/api/v1/me/company/route";
import * as hiresRoute from "@/app/api/v1/me/hires/route";
import * as notificationsRoute from "@/app/api/v1/me/notifications/route";
import * as receivedRoute from "@/app/api/v1/me/received-applications/route";
import * as applicationRoute from "@/app/api/v1/me/received-applications/[id]/route";
import * as answerRoute from "@/app/api/v1/me/received-applications/[id]/answer/route";
import * as myReviewsRoute from "@/app/api/v1/me/reviews/route";
import * as meRoute from "@/app/api/v1/me/route";
import * as sentRoute from "@/app/api/v1/me/sent-offers/route";
import * as cancelRoute from "@/app/api/v1/me/sent-offers/[id]/cancel/route";
import * as sessionsRoute from "@/app/api/v1/me/sessions/route";
import * as whatsappRoute from "@/app/api/v1/me/whatsapp/route";
import * as reportsRoute from "@/app/api/v1/reports/route";
import * as resumeRoute from "@/app/api/v1/resumes/[id]/route";
import * as reviewsRoute from "@/app/api/v1/reviews/route";
import * as workerOffersRoute from "@/app/api/v1/workers/[id]/offers/route";
import * as workersMapRoute from "@/app/api/v1/workers/map/route";
import { db } from "@/lib/db";
import { OFFERS_PER_DAY } from "@/lib/job-offers";
import { callApi, tokenOf } from "./api";
import { applicationStatus, createApplication, createEmployer, createJob, createResume, createSeeker, PASSWORD } from "./data";
import { PHOTO, phonePhoto, uploaded } from "./upload";

type User = { id: string };
type Key = Parameters<typeof callApi>[0];
type Routes = Parameters<typeof callApi>[1];
const DAY = 24 * 60 * 60 * 1000;
const call = async (user: User, key: Key, routes: Routes, rest: Parameters<typeof callApi>[2] = {}) => callApi(key, routes, { token: await tokenOf(user), ...rest });
const me = async (user: User) => (await call(user, "getMe", meRoute)).json;

async function createWorker(visible = true) {
  const seeker = await createSeeker();
  await db.workerProfile.create({ data: { userId: seeker.id, visible, primaryProfession: "waiter", district: "zaqatala" } });
  return seeker;
}
const notify = (user: User, type: "NEW_APPLICATION" | "OFFER_REPLY", link: { applicationId?: string; offerId?: string }) =>
  db.notification.create({ data: { type, sendKey: `test:${type}:${link.applicationId ?? link.offerId}`, userId: user.id, ...link } });

let employer: Awaited<ReturnType<typeof createEmployer>>;
let rival: typeof employer;
beforeEach(async () => {
  [employer, rival] = [await createEmployer(), await createEmployer()];
});

it("the employer's endpoints refuse job seekers", async () => {
  const seeker = await createSeeker();
  const params = { id: seeker.id };
  const all: [Key, Routes, object?][] = [
    ["getReceivedApplications", receivedRoute], ["getReceivedApplication", applicationRoute], ["answerApplication", answerRoute, { status: "ACCEPTED" }],
    ["getWorkerOffers", workerOffersRoute], ["sendOffer", workerOffersRoute, { message: "Come and work with us" }], ["getSentOffers", sentRoute], ["cancelSentOffer", cancelRoute],
    ["getHires", hiresRoute], ["getMyCompany", companyRoute], ["updateMyCompany", companyRoute, { companyName: null, description: null, phone: null, address: null, position: null }],
  ];
  for (const [key, routes, body] of all) {
    expect(await call(seeker, key, routes, { params, body })).toMatchObject({ status: 403, fields: { form: "employersOnly" } });
    expect(await callApi(key, routes, { params, body })).toMatchObject({ status: 401 });
  }
});

describe("received applications", () => {
  const list = (user: User, query = "") => call(user, "getReceivedApplications", receivedRoute, { query });
  const open = (user: User, id: string) => call(user, "getReceivedApplication", applicationRoute, { params: { id } });
  const answer = (user: User, id: string, status: string) => call(user, "answerApplication", answerRoute, { params: { id }, body: { status } });

  it("are listed in pages, by job too, and are new until they are opened", async () => {
    const [jobA, jobB, theirs] = [await createJob(employer), await createJob(employer), await createJob(rival)];
    const applications = [];
    for (let i = 0; i < 3; i++) {
      const application = await createApplication(i < 2 ? jobA : jobB, await createSeeker(), { createdAt: new Date(Date.now() - i * 1000) });
      await notify(employer, "NEW_APPLICATION", { applicationId: application.id });
      applications.push(application);
    }
    await createApplication(theirs, await createSeeker());

    const first = (await list(employer, "?limit=2")).json;
    const second = (await list(employer, `?limit=2&cursor=${first.nextCursor}`)).json;
    expect([...first.items, ...second.items].map(({ id, isNew }) => [id, isNew])).toEqual(applications.map(({ id }) => [id, true]));
    expect(second.nextCursor).toBeNull();
    expect((await list(employer, `?jobId=${jobB.id}`)).json).toMatchObject({ items: [{ id: applications[2].id }], newCount: 3 });
    expect((await list(employer, `?jobId=${theirs.id}`)).json.items).toEqual([]);

    expect((await open(employer, applications[0].id)).json.isNew).toBe(true);
    expect((await list(employer)).json).toMatchObject({ items: [{ isNew: false }, { isNew: true }, { isNew: true }], newCount: 2 });
    expect(await me(employer)).toMatchObject({ newApplications: 2, company: { id: employer.companyId, isPrivatePerson: false } });
  });

  it("show the message, contacts and CV, and no longer after a withdrawal", async () => {
    const seeker = await createSeeker();
    const resume = await createResume(seeker);
    const application = await createApplication(await createJob(employer), seeker, { message: "Hello", resumeId: resume.id });
    expect((await open(employer, application.id)).json).toMatchObject({ message: "Hello", resume: { id: resume.id, fileName: "cv.pdf" }, applicant: { email: seeker.email, hasPage: true }, canAccept: true, canReject: true });
    const file = async (user: User) => (await resumeRoute.GET(new Request("http://test/api/v1/x", { headers: { Authorization: `Bearer ${await tokenOf(user)}` } }), { params: Promise.resolve({ id: resume.id }) })).status;
    expect([await file(employer), await file(rival)]).toEqual([200, 404]);

    await db.application.update({ where: { id: application.id }, data: { status: "WITHDRAWN", message: null, resumeId: null } });
    expect((await open(employer, application.id)).json).toMatchObject({ status: "WITHDRAWN", message: null, resume: null, applicant: { email: null, phone: null }, canAccept: false, canReject: false });
    expect(await answer(employer, application.id, "ACCEPTED")).toMatchObject({ status: 409, fields: { form: "answerClosed" } });
  });

  it("are answered by their employer only", async () => {
    const seeker = await createSeeker();
    const application = await createApplication(await createJob(employer), seeker);
    expect(await open(rival, application.id)).toMatchObject({ status: 404 });
    expect(await answer(rival, application.id, "ACCEPTED")).toMatchObject({ status: 404 });
    expect(await answer(employer, application.id, "WITHDRAWN")).toMatchObject({ status: 422 });
    expect(await applicationStatus(application)).toBe("NEW");
    expect(await answer(employer, application.id, "ACCEPTED")).toMatchObject({ status: 200, json: { status: "ACCEPTED", canAccept: false, canReject: true } });
    expect(await db.notification.count({ where: { userId: seeker.id, type: "APPLICATION_STATUS" } })).toBe(1);
    expect(await answer(employer, application.id, "NEW")).toMatchObject({ status: 200, json: { status: "NEW" } });
    expect(await db.notification.count({ where: { userId: seeker.id, type: "APPLICATION_STATUS" } })).toBe(0);
  });
});

describe("sent offers", () => {
  const message = "Come and work with us";
  const send = (user: User, worker: User, body: object = { message }) => call(user, "sendOffer", workerOffersRoute, { params: { id: worker.id }, body });
  const options = (user: User, worker: User) => call(user, "getWorkerOffers", workerOffersRoute, { params: { id: worker.id } });
  const sent = (user: User, query = "") => call(user, "getSentOffers", sentRoute, { query });
  const cancel = (user: User, id: string) => call(user, "cancelSentOffer", cancelRoute, { params: { id } });

  it("go to people with a public profile, once at a time, about the employer's own listed jobs", async () => {
    const [worker, hidden] = [await createWorker(), await createWorker(false)];
    const [job, theirs] = [await createJob(employer), await createJob(rival)];
    await createJob(employer, { status: "CLOSED" });
    expect((await options(employer, worker)).json).toEqual({ available: true, jobs: [{ id: job.id, title: job.title, waiting: false }], generalWaiting: false, offers: [] });
    expect((await options(employer, hidden)).json.available).toBe(false);
    expect(await options(employer, rival)).toMatchObject({ status: 404, fields: { form: "notAvailable" } });

    expect(await send(employer, hidden)).toMatchObject({ status: 404, fields: { form: "notAvailable" } });
    expect(await send(employer, worker, { message: "Hi" })).toMatchObject({ status: 422, fields: { message: "messageShort" } });
    expect(await send(employer, worker, { message, jobId: theirs.id })).toMatchObject({ status: 422, fields: { jobId: "jobInvalid" } });
    expect(await send(employer, worker, { message, jobId: job.id })).toMatchObject({ status: 201, json: { status: "PENDING", worker: { id: worker.id }, job: { id: job.id } } });
    expect(await send(employer, worker, { message, jobId: job.id })).toMatchObject({ status: 409, fields: { form: "alreadySent" } });
    expect((await options(employer, worker)).json).toMatchObject({ jobs: [{ waiting: true }], generalWaiting: false, offers: [{ message }] });
    expect((await options(rival, worker)).json.offers).toEqual([]);
  });

  it("stop at the daily limit", async () => {
    const worker = await createWorker();
    await db.jobOffer.createMany({ data: Array.from({ length: OFFERS_PER_DAY }, () => ({ employerId: employer.id, workerId: worker.id, message, status: "DECLINED" as const, respondedAt: new Date() })) });
    expect(await send(employer, worker)).toMatchObject({ status: 429, fields: { form: "tooMany" } });
  });

  it("show an answer as new once, and only the returned ones are seen", async () => {
    const worker = await createWorker();
    const offers = [];
    for (let i = 0; i < 2; i++) {
      const offer = await db.jobOffer.create({ data: { employerId: employer.id, workerId: worker.id, message, status: "ACCEPTED", reply: "Yes", respondedAt: new Date(), createdAt: new Date(Date.now() - i * 1000) } });
      await notify(employer, "OFFER_REPLY", { offerId: offer.id });
      offers.push(offer);
    }
    expect((await me(employer)).unseenOffers).toBe(2);
    expect((await sent(employer, "?limit=1")).json).toMatchObject({ items: [{ id: offers[0].id, isNew: true, reply: "Yes", canCancel: true }], nextCursor: expect.any(String) });
    expect(await me(employer)).toMatchObject({ unseenOffers: 1, unreadNotifications: 1 });
    expect((await sent(employer)).json.items.map(({ isNew }: { isNew: boolean }) => isNew)).toEqual([false, true]);
    expect((await sent(rival)).json.items).toEqual([]);
  });

  it("are cancelled by their sender while the work is ahead", async () => {
    const worker = await createWorker();
    const offer = await db.jobOffer.create({ data: { employerId: employer.id, workerId: worker.id, message, status: "ACCEPTED", respondedAt: new Date() } });
    // Someone else's is answered like one that is over
    expect(await cancel(rival, offer.id)).toMatchObject({ status: 409, fields: { form: "offerClosed" } });
    expect(await cancel(employer, offer.id)).toMatchObject({ status: 200, json: { status: "CANCELLED", canCancel: false } });
    expect(await db.notification.count({ where: { userId: worker.id, type: "OFFER_CANCELLED" } })).toBe(1);
    expect(await cancel(employer, offer.id)).toMatchObject({ status: 409, fields: { form: "offerClosed" } });
  });
});

describe("hires", () => {
  const hires = (user: User, query = "") => call(user, "getHires", hiresRoute, { query });

  it("are the accepted people by job, current and past", async () => {
    const [worker, other, agreed] = [await createSeeker(), await createSeeker(), await createWorker()];
    await db.user.update({ where: { id: worker.id }, data: { phone: `+99450${String(Date.now()).slice(-7)}` } });
    const [job, done] = [await createJob(employer), await createJob(employer, { status: "COMPLETED", completedAt: new Date() })];
    const application = await createApplication(job, worker, { status: "ACCEPTED" });
    await createApplication(job, other);
    await createApplication(done, other, { status: "ACCEPTED" });
    const offer = await db.jobOffer.create({ data: { employerId: employer.id, workerId: agreed.id, message: "Come and work with us", status: "ACCEPTED", respondedAt: new Date() } });

    const current = (await hires(employer)).json;
    expect(current).toMatchObject({ currentCount: 1, pastCount: 1, nextCursor: null, agreements: [{ id: offer.id, personId: agreed.id }] });
    expect(current.items).toMatchObject([{ job: { id: job.id, open: true }, canComplete: true, completeReminder: false, unanswered: true, hires: [{ id: application.id, source: "application", worker: { id: worker.id, hasPage: true }, phone: expect.any(String), canReview: false }] }]);
    const past = (await hires(employer, "?view=past")).json;
    expect(past.items).toMatchObject([{ job: { id: done.id, open: false }, completed: true, hires: [{ phone: null, canReview: true }] }]);
    expect(past.agreements).toEqual([]);
    expect((await hires(rival)).json).toMatchObject({ items: [], currentCount: 0 });
    expect(await hires(employer, "?cursor=x")).toMatchObject({ status: 422, fields: { cursor: "invalid" } });
  });

  it("ask for the completion of a one-day job when the day is over", async () => {
    const job = await createJob(employer, { employmentType: "ONE_DAY", status: "ARCHIVED", workStart: new Date(Date.now() - 2 * DAY), durationHours: 8, publishedAt: new Date(Date.now() - 5 * DAY) });
    await createApplication(job, await createSeeker(), { status: "ACCEPTED", updatedAt: new Date(Date.now() - 3 * DAY) });
    const items = [...(await hires(employer)).json.items, ...(await hires(employer, "?view=past")).json.items];
    expect(items).toMatchObject([{ ended: true, completed: false, canComplete: true, completeReminder: true, hires: [{ canReview: true }] }]);
  });
});

describe("own company", () => {
  const body = { companyName: "x", description: "We cook", phone: "050 765 43 21", address: "Main street 1", position: { latitude: 41.204811, longitude: 47.170922 } };
  const save = (user: User, change: object = {}) => call(user, "updateMyCompany", companyRoute, { body: { ...body, companyName: `Kitchen ${user.id}`, ...change } });

  it("is saved with its links, and its jobs move with its point", async () => {
    const job = await createJob(employer, { geoSource: "COMPANY", geoExact: true, latitude: 40, longitude: 49 });
    const saved = await save(employer, { socialLinks: { instagram: "@kitchen" } });
    expect(saved).toMatchObject({ status: 200, json: { companyName: `Kitchen ${employer.id}`, isPrivatePerson: false, description: "We cook", phone: "+994507654321", position: body.position } });
    expect((await call(employer, "getMyCompany", companyRoute)).json).toEqual(saved.json);
    expect((await me(employer)).socialLinks.instagram).toContain("kitchen");
    expect(await db.job.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject(body.position);
    // Left out: stays
    await save(employer);
    expect((await me(employer)).socialLinks.instagram).toContain("kitchen");
    await save(employer, { socialLinks: { instagram: null } });
    expect((await me(employer)).socialLinks.instagram).toBeNull();
  });

  it("becomes a private person's: their own name and a rounded point", async () => {
    const { json } = await save(employer, { companyName: null });
    expect(json).toMatchObject({ companyName: null, isPrivatePerson: true, name: employer.name });
    expect(json.position).not.toEqual(body.position);
  });

  it("refuses a name that is taken, and what cannot be read", async () => {
    await save(rival);
    expect(await save(employer, { companyName: `KITCHEN  ${rival.id}` })).toMatchObject({ status: 409, fields: { companyName: "companyNameTaken" } });
    expect(await save(employer, { position: { latitude: 200, longitude: 1 }, phone: "1" })).toMatchObject({ status: 422, fields: { position: "locationInvalid", phone: "phoneInvalid" } });
    expect(await save(employer, { socialLinks: { instagram: "https://example.com/a b" } })).toMatchObject({ status: 422, fields: { instagram: "socialInvalid" } });
  });
});

describe("maps", () => {
  it("show workers by profession and place only", async () => {
    const [worker, hidden] = [await createWorker(), await createWorker(false)];
    await db.user.update({ where: { id: worker.id }, data: { name: `Mapped ${worker.id}` } });
    await db.district.updateMany({ where: { slug: "zaqatala", latitude: null }, data: { latitude: 41.63, longitude: 46.64 } });
    const { status, json } = await callApi("getWorkersMap", workersMapRoute, { query: "?districts=zaqatala&profession=waiter" });
    expect(status).toBe(200);
    expect(json.items.find(({ id }: User) => id === worker.id)).toMatchObject({ profession: "waiter", place: { district: "zaqatala", name: null }, position: { approximate: true } });
    expect(JSON.stringify(json)).not.toContain(hidden.id);
    expect(JSON.stringify(json)).not.toContain("Mapped");
  });

  it("can start at a town", async () => {
    const { json } = await callApi("getLocations", locationsRoute, { params: { slug: "zaqatala" } });
    const places = await db.location.findMany({ where: { id: { in: json.items.map(({ id }: { id: number }) => id) } } });
    for (const { id, latitude, longitude } of places) expect(json.items.find((item: { id: number }) => item.id === id).center).toEqual(latitude === null ? null : { latitude, longitude });
  });
});

describe("the endpoints for everyone", () => {
  it("work for an employer: notifications, chats, reviews, reports, sessions, photo, WhatsApp and deletion", async () => {
    const worker = await createWorker();
    const job = await createJob(employer, { status: "COMPLETED", completedAt: new Date() });
    const application = await createApplication(job, worker, { status: "ACCEPTED" });
    await notify(employer, "NEW_APPLICATION", { applicationId: application.id });
    expect((await call(employer, "getNotifications", notificationsRoute)).json.items).toMatchObject([{ type: "NEW_APPLICATION", application: { id: application.id }, job: { id: job.id } }]);

    const message = { text: "Hello", clientKey: crypto.randomUUID() };
    expect(await call(employer, "sendChatMessage", messagesRoute, { params: { userId: worker.id }, body: message })).toMatchObject({ status: 201 });
    expect((await call(employer, "getChats", chatsRoute)).json.items).toHaveLength(1);

    expect((await call(employer, "getMyReviews", myReviewsRoute)).json.pending).toHaveLength(1);
    expect(await call(employer, "createReview", reviewsRoute, { body: { jobId: job.id, subjectId: worker.id, rating: 5, comment: "Came on time and worked well" } })).toMatchObject({ status: 201 });
    expect((await call(employer, "createReport", reportsRoute, { body: { targetType: "USER", targetId: worker.id, reason: "OTHER", details: "A test" } })).status).toBeLessThan(300);
    expect((await call(employer, "getSessions", sessionsRoute)).status).toBe(200);

    const uploadId = await uploaded(employer, await phonePhoto(), { purpose: "AVATAR", ...PHOTO });
    expect(await call(employer, "setAvatar", avatarRoute, { body: { uploadId } })).toMatchObject({ status: 200 });
    expect((await call(employer, "getMyCompany", companyRoute)).json.logo).toMatchObject({ id: expect.any(String) });
    expect(await call(employer, "setWhatsapp", whatsappRoute, { body: { number: null, shown: false } })).toMatchObject({ status: 200 });
    expect(await call(employer, "deleteMe", meRoute, { body: { confirm: true, password: PASSWORD } })).toMatchObject({ status: 204 });
  });
});
