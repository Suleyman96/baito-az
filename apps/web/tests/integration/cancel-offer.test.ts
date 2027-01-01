import { beforeEach, describe, expect, it, vi } from "vitest";
import * as notificationsRoute from "@/app/api/v1/me/notifications/route";
import { db } from "@/lib/db";
import { readHires } from "@/lib/hire-queries";
import { cancelJobOffer, respondToOffer, sendJobOffer } from "@/lib/job-offer-actions";
import { getUnseenOfferCount, markOffersSeen } from "@/lib/job-offer-queries";
import type { Email } from "@/lib/notification-email";
import { callApi, tokenOf } from "./api";
import { createEmployer, createJob, createSeeker } from "./data";
import { actAs, afterResponse, form } from "./request";

// Never Resend: this one only remembers what it was given
const sent = vi.hoisted(() => [] as Email[]);
vi.mock("@/lib/mailer", () => ({ mailer: { configured: true, send: async (email: Email) => void sent.push(email) } }));

const DAY = 24 * 60 * 60 * 1000;
let employer: Awaited<ReturnType<typeof createEmployer>>;
let seeker: Awaited<ReturnType<typeof createSeeker>>;

beforeEach(async () => {
  sent.length = 0;
  [employer, seeker] = await Promise.all([createEmployer(), createSeeker()]);
});

const accepted = (job?: { id: string }, data: object = {}) =>
  db.jobOffer.create({ data: { employerId: employer.id, workerId: seeker.id, jobId: job?.id, message: "Come and work with us", status: "ACCEPTED", respondedAt: new Date(), seenAt: new Date(), replySeenAt: new Date(), ...data } });
const statusOf = async ({ id }: { id: string }) => (await db.jobOffer.findUniqueOrThrow({ where: { id } })).status;
async function cancel(offer: { id: string }, by: Parameters<typeof actAs>[0]) {
  await actAs(by);
  await cancelJobOffer(form({ id: offer.id, lang: "en" }));
  await Promise.all(afterResponse);
}

describe("an accepted offer", () => {
  it.each(["worker", "employer"] as const)("is cancelled by the %s, and the other side is told once", async (who) => {
    const [me, other] = who === "worker" ? [seeker, employer] : [employer, seeker];
    const company = await db.company.findUniqueOrThrow({ where: { id: employer.companyId } });
    const job = await createJob(employer);
    const offer = await accepted(job);
    expect(await readHires(seeker.id, "SEEKER")).toHaveLength(1);
    await cancel(offer, me);
    await cancel(offer, me);
    await cancel(offer, other);

    expect(await statusOf(offer)).toBe("CANCELLED");
    expect(await db.notification.findMany({ where: { offerId: offer.id }, select: { type: true, userId: true } })).toEqual([{ type: "OFFER_CANCELLED", userId: other.id }]);
    const { json } = await callApi("getNotifications", notificationsRoute, { token: await tokenOf(other), query: "" });
    expect(json.items).toMatchObject([{ type: "OFFER_CANCELLED", actorName: who === "worker" ? seeker.name : company.name, offer: { id: offer.id, status: "CANCELLED" }, job: { title: job.title } }]);

    const role = who === "worker" ? "EMPLOYER" : "SEEKER";
    expect(await getUnseenOfferCount(other.id, role)).toBe(1);
    await markOffersSeen(other.id, role);
    expect(await getUnseenOfferCount(other.id, role)).toBe(0);
    expect(await db.notification.count({ where: { userId: other.id, readAt: null } })).toBe(0);

    expect(sent.map(({ to }) => to)).toEqual([other.email]);
    expect(sent[0].text).toContain(job.title);
    expect(sent[0].subject + sent[0].text).not.toContain(me.name);
  });

  it("is no longer work that either of them has", async () => {
    const offer = await accepted(await createJob(employer));
    await cancel(offer, seeker);
    expect(await db.jobOffer.count({ where: { workerId: seeker.id, status: "ACCEPTED" } })).toBe(0);
    expect(await readHires(employer.id, "EMPLOYER")).toEqual([]);
  });

  it("can be cancelled when it names no job", async () => {
    const offer = await accepted();
    await cancel(offer, employer);
    expect(await statusOf(offer)).toBe("CANCELLED");
  });

  it("cannot be cancelled by anyone else", async () => {
    const offer = await accepted();
    for (const stranger of [await createSeeker(), await createEmployer()]) await cancel(offer, stranger);
    expect(await statusOf(offer)).toBe("ACCEPTED");
  });

  it("stays when the work has started or was completed, or nobody could review it", async () => {
    const started = await createJob(employer, { employmentType: "ONE_DAY", workStart: new Date(Date.now() - 60_000), durationHours: 5 });
    const completed = await createJob(employer, { status: "COMPLETED", completedAt: new Date() });
    const before = { createdAt: new Date(Date.now() - 2 * DAY), respondedAt: new Date(Date.now() - DAY) };
    for (const job of [started, completed]) {
      const offer = await accepted(job, before);
      await cancel(offer, seeker);
      expect(await statusOf(offer)).toBe("ACCEPTED");
    }
    expect(sent).toEqual([]);
  });

  it("only when accepted, and a cancelled one takes no answer", async () => {
    for (const status of ["PENDING", "DECLINED"] as const) {
      const offer = await accepted(undefined, { status });
      await cancel(offer, employer);
      expect(await statusOf(offer)).toBe(status);
    }
    const offer = await accepted();
    await cancel(offer, employer);
    await actAs(seeker);
    expect(await respondToOffer(offer.id, undefined, form({ decision: "ACCEPTED", lang: "en" }))).toMatchObject({ errors: { form: "offerClosed" } });
    expect(await statusOf(offer)).toBe("CANCELLED");
  });

  it("leaves room for a new one", async () => {
    await db.workerProfile.upsert({ where: { userId: seeker.id }, create: { userId: seeker.id, visible: true, primaryProfession: "waiter", district: "zaqatala" }, update: { visible: true } });
    await cancel(await accepted(), seeker);
    await actAs(employer);
    expect(await sendJobOffer(seeker.id, undefined, form({ message: "Would you come after all?" }))).toMatchObject({ sent: true });
  });
});
