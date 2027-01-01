import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { sendMessage } from "@/lib/message-actions";
import type { Email } from "@/lib/notification-email";
import { markChatRead } from "@/server/services/messages";
import { limitKey } from "@/server/services/rate-limit";
import { createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs, afterResponse } from "./request";

// Never Resend: this one only remembers what it was given
const fake = vi.hoisted(() => ({ configured: true, failing: false, sent: [] as Email[], waits: [] as number[], meanwhile: async () => {} }));
vi.mock("@/lib/mailer", () => ({
  mailer: {
    get configured() { return fake.configured; },
    send: async (email: Email) => {
      if (fake.failing) throw new Error("No connection");
      fake.sent.push(email);
    },
  },
}));
// The time to read it passes at once, with what happens in it
vi.mock("node:timers/promises", () => ({ setTimeout: async (ms: number) => void (fake.waits.push(ms), await fake.meanwhile()) }));

let employer: Awaited<ReturnType<typeof createEmployer>>;
let seeker: Awaited<ReturnType<typeof createSeeker>>;
type Person = Parameters<typeof actAs>[0] & { id: string };

beforeEach(async () => {
  Object.assign(fake, { configured: true, failing: false, sent: [], waits: [], meanwhile: async () => {} });
  await db.rateLimit.deleteMany();
  [employer, seeker] = await Promise.all([createEmployer(), createSeeker()]);
  await createApplication(await createJob(employer), seeker, { status: "ACCEPTED" });
});

async function write(from: Person, to: Person, text = "Gizli söz", key: string = randomUUID()) {
  await actAs(from);
  expect(await sendMessage(to.id, text, key)).toEqual({});
  await Promise.all(afterResponse);
}
const addresses = () => fake.sent.map(({ to }) => to);
const hourPasses = () => db.rateLimit.updateMany({ where: { key: { startsWith: "messageEmailHour:" } }, data: { resetAt: new Date(0) } });

it("tells either side about a message, and neither who wrote it nor what", async () => {
  await write(employer, seeker);
  await write(seeker, employer);
  expect(addresses()).toEqual([seeker.email, employer.email]);
  expect(fake.sent[0].text).toMatch(new RegExp(`/az/my/messages/${employer.id}$`, "m"));
  expect(fake.sent[1].text).toMatch(new RegExp(`/az/my/messages/${seeker.id}$`, "m"));
  const company = await db.company.findUniqueOrThrow({ where: { id: employer.companyId } });
  for (const { subject, text } of fake.sent) for (const secret of ["Gizli", company.name, employer.name, seeker.name]) expect(subject + text).not.toContain(secret);
  expect(fake.waits).toEqual([45_000, 45_000]);
});

it("sends nothing to someone who reads it meanwhile", async () => {
  fake.meanwhile = async () => void (await markChatRead(seeker, employer.id, 1));
  await write(employer, seeker);
  expect(addresses()).toEqual([]);
  // The next one stays unread
  fake.meanwhile = async () => {};
  await write(employer, seeker);
  expect(addresses()).toEqual([seeker.email]);
});

it("sends one an hour for a conversation, and not one for a message sent twice", async () => {
  const key = randomUUID();
  await write(employer, seeker, "Bir", key);
  await hourPasses();
  await write(employer, seeker, "Bir", key);
  expect(addresses()).toHaveLength(1);
  await write(employer, seeker, "İki");
  await write(employer, seeker, "Üç");
  expect(addresses()).toHaveLength(2);
});

it("sends at most five a day to one person", async () => {
  for (let i = 0; i < 7; i++) {
    await write(employer, seeker, `Mesaj ${i}`);
    await hourPasses();
  }
  expect(addresses()).toHaveLength(5);
});

it("tries again with the next message when it could not be sent", async () => {
  fake.failing = true;
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await write(employer, seeker);
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
  expect(await db.rateLimit.findUnique({ where: { key: limitKey("messageEmailDay", seeker.id) } })).toMatchObject({ count: 0 });
  fake.failing = false;
  await write(employer, seeker);
  expect(addresses()).toEqual([seeker.email]);
});

it("sends nothing without an address, to a blocked account or without a mail service", async () => {
  fake.meanwhile = async () => void (await db.user.update({ where: { id: seeker.id }, data: { blockedAt: new Date() } }));
  await write(employer, seeker);
  await db.user.update({ where: { id: seeker.id }, data: { blockedAt: null, email: null, phone: `+99450${String(Math.random()).slice(2, 9)}` } });
  fake.meanwhile = async () => {};
  await write(employer, seeker);
  await db.user.update({ where: { id: seeker.id }, data: { email: seeker.email } });
  fake.configured = false;
  await write(employer, seeker);
  expect(addresses()).toEqual([]);
});
