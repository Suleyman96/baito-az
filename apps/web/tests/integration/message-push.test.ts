import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import * as messagesRoute from "@/app/api/v1/me/chats/[userId]/messages/route";
import * as tokenRoute from "@/app/api/v1/me/push-token/route";
import { db } from "@/lib/db";
import type { PushMessage } from "@/server/push/types";
import { markChatRead } from "@/server/services/messages";
import { callApi, tokenOf } from "./api";
import { createApplication, createEmployer, createJob, createSeeker } from "./data";
import { afterResponse } from "./request";

// Never Expo: this one only remembers what it was given
const fake = vi.hoisted(() => ({ configured: true, failing: false, sent: [] as PushMessage[], waits: [] as number[], meanwhile: async () => {} }));
vi.mock("@/server/push/sender", () => ({
  pushSender: {
    get configured() { return fake.configured; },
    send: async (messages: PushMessage[]) => {
      if (fake.failing) throw new Error("Expo send 503: no data");
      fake.sent.push(...messages);
      return messages.map(() => ({ id: crypto.randomUUID() }));
    },
    receipts: async () => new Map(),
  },
}));
// The time to read it passes at once, with what happens in it
vi.mock("node:timers/promises", () => ({ setTimeout: async (ms: number) => void (fake.waits.push(ms), await fake.meanwhile()) }));

type Person = { id: string; name: string };
let employer: Awaited<ReturnType<typeof createEmployer>>;
let seeker: Awaited<ReturnType<typeof createSeeker>>;

beforeEach(async () => {
  Object.assign(fake, { configured: true, failing: false, sent: [], waits: [], meanwhile: async () => {} });
  [employer, seeker] = await Promise.all([createEmployer(), createSeeker()]);
  await createApplication(await createJob(employer), seeker, { status: "ACCEPTED" });
});

async function phoneOf(user: Person, locale = "en") {
  const pushToken = `ExponentPushToken[${randomUUID()}]`;
  expect((await callApi("setPushToken", tokenRoute, { token: await tokenOf(user), body: { token: pushToken, platform: "ANDROID", locale } })).status).toBe(204);
  return pushToken;
}
async function post(from: Person, to: Person, text = "Secret words", clientKey: string = randomUUID()) {
  const { status } = await callApi("sendChatMessage", messagesRoute, { token: await tokenOf(from), params: { userId: to.id }, body: { text, clientKey } });
  expect(status).toBeLessThan(300);
}
async function write(...input: Parameters<typeof post>) {
  await post(...input);
  await Promise.all(afterResponse);
}

it("tells every phone of either side, and neither who wrote nor what", async () => {
  const [first, second, boss] = [await phoneOf(seeker), await phoneOf(seeker, "ru"), await phoneOf(employer)];
  await write(employer, seeker);
  expect(fake.sent.map(({ to, title }) => `${to} ${title}`).sort()).toEqual([`${first} New message`, `${second} Новое сообщение`].sort());
  expect(fake.sent[0].data).toEqual({ type: "NEW_MESSAGE", chatUserId: employer.id });
  // One message per conversation, which the phone shows by itself
  expect(fake.sent[0]).toMatchObject({ threadId: `chat-${employer.id}`, tag: `chat-${employer.id}` });
  fake.sent = [];
  await write(seeker, employer);
  expect(fake.sent).toMatchObject([{ to: boss, data: { chatUserId: seeker.id } }]);
  for (const secret of ["Secret", seeker.name]) expect(fake.sent[0].title + fake.sent[0].body).not.toContain(secret);
  expect(fake.waits).toEqual([10_000, 10_000]);
});

it("stays silent for someone who reads it meanwhile, and for a message sent twice", async () => {
  await phoneOf(seeker);
  const key = randomUUID();
  fake.meanwhile = async () => void (await markChatRead(seeker, employer.id, 1));
  await write(employer, seeker, "One", key);
  fake.meanwhile = async () => {};
  await write(employer, seeker, "One", key);
  expect(fake.sent).toEqual([]);
});

it("announces only the last of several messages in a row", async () => {
  await phoneOf(seeker);
  let more = true;
  fake.meanwhile = async () => {
    if (!more) return;
    more = false;
    await post(employer, seeker, "Two");
  };
  await write(employer, seeker, "One");
  // The second one's own wait
  await Promise.all(afterResponse);
  expect(fake.sent).toHaveLength(1);
});

it("sends nothing to an ended login or a blocked account, and nothing when it is off", async () => {
  await phoneOf(seeker);
  await db.session.updateMany({ where: { userId: seeker.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await write(employer, seeker);
  await db.session.updateMany({ where: { userId: seeker.id }, data: { expiresAt: new Date(Date.now() + 100_000) } });
  fake.meanwhile = async () => void (await db.user.update({ where: { id: seeker.id }, data: { blockedAt: new Date() } }));
  await write(employer, seeker);
  await db.user.update({ where: { id: seeker.id }, data: { blockedAt: null } });
  Object.assign(fake, { meanwhile: async () => {}, configured: false });
  await write(employer, seeker);
  expect(fake.sent).toEqual([]);
});

it("does not disturb the sending when it fails, and logs no token", async () => {
  const token = await phoneOf(seeker);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  fake.failing = true;
  await write(employer, seeker);
  expect(log).toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).not.toContain(token);
  log.mockRestore();
});
