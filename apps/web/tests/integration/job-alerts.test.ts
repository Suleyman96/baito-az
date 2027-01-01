import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { closeOwnJob, reviewJob } from "@/lib/job-actions";
import { addJobAlert, removeJobAlert } from "@/lib/job-alert-actions";
import type { Email } from "@/lib/notification-email";
import { softDeleteUser } from "@/server/services/account-deletion";
import { listAlerts, MAX_ALERTS, sendAlertEmails } from "@/server/services/job-alerts";
import { createAdmin, createEmployer, createJob, createSeeker } from "./data";
import { actAs, form } from "./request";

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

const mails = () => fake.sent.filter(({ to }) => to === seeker.email);
const DAY = 24 * 60 * 60 * 1000;
let employer: Awaited<ReturnType<typeof createEmployer>>;
let admin: Awaited<ReturnType<typeof createAdmin>>;
let own: { id: number; slug: string };
let seeker: Awaited<ReturnType<typeof createSeeker>>;

beforeEach(async () => {
  Object.assign(fake, { configured: true, failing: false, sent: [] });
  // Other tests' alerts and notifications must not take part: the run is for the whole site
  await db.jobAlert.deleteMany();
  await db.notification.deleteMany({ where: { type: "NEW_JOB" } });
  // Of its own, so that jobs other test files publish meanwhile match none of these alerts
  own = await db.category.create({ data: { slug: `alerts-${randomUUID()}` } });
  [employer, admin, seeker] = await Promise.all([createEmployer(), createAdmin(), createSeeker()]);
});

async function alert(person: Parameters<typeof actAs>[0], district = "", category = own.slug) {
  await actAs(person);
  await addJobAlert(form({ lang: "en", district, category }));
}
async function decide(job: { id: string }, decision: "approve" | "reject") {
  await actAs(admin);
  await reviewJob(form({ id: job.id, decision }));
}
/** A job that an admin has just approved, and where it is */
async function publish(data: object = {}) {
  const job = await createJob(employer, { status: "PENDING", categoryId: own.id, ...data });
  await decide(job, "approve");
  const { category, location } = await db.job.findUniqueOrThrow({ where: { id: job.id }, select: { category: true, location: { select: { district: true } } } });
  return { job, category: category.slug, district: location.district.slug };
}
const toldTo = (user: { id: string }, job?: { id: string }) => db.notification.count({ where: { userId: user.id, type: "NEW_JOB", jobId: job?.id } });

describe("an alert", () => {
  it("is added once, up to the limit, and removed only by its owner", async () => {
    await alert(seeker, "qax", "");
    await alert(seeker, "qax", "");
    expect(await listAlerts(seeker)).toMatchObject([{ district: { slug: "qax" }, category: null }]);
    for (const slug of ["zaqatala", "balaken", "sheki", "qabala", "oguz", "baku"]) await alert(seeker, slug);
    const all = await listAlerts(seeker);
    expect(all.length).toBeLessThanOrEqual(MAX_ALERTS);

    await actAs(await createSeeker());
    await removeJobAlert(form({ id: all[0].id }));
    expect(await listAlerts(seeker)).toHaveLength(all.length);
    await actAs(seeker);
    await removeJobAlert(form({ id: all[0].id }));
    expect(await listAlerts(seeker)).toHaveLength(all.length - 1);
  });

  it("is not for employers, and goes with the account", async () => {
    await alert(employer);
    expect(await listAlerts(employer)).toEqual([]);
    await alert(seeker);
    await softDeleteUser(seeker.id);
    expect(await listAlerts(seeker)).toEqual([]);
  });
});

describe("a job that is published", () => {
  it("is told to those who asked for its district and category, and to nobody else", async () => {
    const { district, category } = await publish();
    const otherDistrict = district === "qax" ? "zaqatala" : "qax";
    const { slug: otherCategory } = await db.category.create({ data: { slug: `alerts-${randomUUID()}` } });
    const wishes: [string, string, number][] = [["", "", 1], [district, "", 1], ["", category, 1], [district, category, 1], [otherDistrict, "", 0], ["", otherCategory, 0], [district, otherCategory, 0], [otherDistrict, category, 0]];
    const people = await Promise.all(wishes.map(() => createSeeker()));
    for (const [i, [d, c]] of wishes.entries()) await alert(people[i], d, c);
    const { job } = await publish();
    expect(await Promise.all(people.map((person) => toldTo(person, job)))).toEqual(wishes.map(([, , told]) => told));
  });

  it("is told once, with two matching alerts and after another review", async () => {
    await alert(seeker);
    const { job, district } = await publish();
    await alert(seeker, district);
    await db.job.update({ where: { id: job.id }, data: { status: "PENDING" } });
    await decide(job, "approve");
    expect(await toldTo(seeker, job)).toBe(1);
  });

  it("is not told when it was rejected, or to someone who is blocked", async () => {
    await alert(seeker);
    const job = await createJob(employer, { status: "PENDING", categoryId: own.id });
    await decide(job, "reject");
    expect(await toldTo(seeker, job)).toBe(0);
    await db.user.update({ where: { id: seeker.id }, data: { blockedAt: new Date() } });
    expect(await toldTo(seeker, (await publish()).job)).toBe(0);
  });
});

describe("the daily email", () => {
  it("names all new jobs at once, and only once", async () => {
    await alert(seeker);
    const jobs = [await publish({ title: "Picking hazelnuts" }), await publish({ title: "Washing cars" })];
    expect(await sendAlertEmails()).toBe(1);
    expect(await sendAlertEmails()).toBe(0);
    expect(mails()).toHaveLength(1);
    expect(mails()[0]).toMatchObject({ to: seeker.email, subject: expect.stringContaining("2") });
    for (const { job } of jobs) expect(mails()[0].text).toContain(`/az/jobs/${job.id}`);
    expect(mails()[0].text).toContain("/az/my/alerts");
  });

  it("leaves out jobs that were looked at, closed, or are old, and people without an email", async () => {
    await alert(seeker);
    const [seen, closed, old] = [await publish(), await publish(), await publish()];
    await db.notification.updateMany({ where: { jobId: seen.job.id, type: "NEW_JOB" }, data: { readAt: new Date() } });
    await actAs(employer);
    await closeOwnJob(form({ id: closed.job.id }));
    await db.notification.updateMany({ where: { jobId: old.job.id, type: "NEW_JOB" }, data: { createdAt: new Date(Date.now() - 3 * DAY) } });
    expect(await sendAlertEmails()).toBe(0);
    await publish();
    await db.user.update({ where: { id: seeker.id }, data: { email: null, phone: `+99455${Math.floor(2_000_000 + Math.random() * 7_999_999)}` } });
    expect(await sendAlertEmails()).toBe(0);
    expect(mails()).toEqual([]);
  });

  it("writes down a failure, and does nothing without a mail service", async () => {
    await alert(seeker);
    await publish();
    fake.configured = false;
    expect(await sendAlertEmails()).toBe(0);
    Object.assign(fake, { configured: true, failing: true });
    expect(await sendAlertEmails()).toBe(0);
    expect(await db.notification.findFirstOrThrow({ where: { userId: seeker.id, type: "NEW_JOB" } })).toMatchObject({ emailStatus: "FAILED", emailedAt: null });
  });
});
