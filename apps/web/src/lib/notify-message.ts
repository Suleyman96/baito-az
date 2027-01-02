import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { defaultLocale } from "@/i18n/config";
import { db } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { appUrl, buildMessageEmail } from "@/lib/notification-email";
import { describeError } from "@/server/log";
import { pushSender } from "@/server/push/sender";
import { pushNewMessage } from "@/server/services/push";
import { checkLimits, giveBack } from "@/server/services/rate-limit";
import type { Viewer } from "@/server/services/result";

/** Whoever has the conversation open reads a new message within this time and needs no push message */
const GLANCE_TIME = 10_000;
/** And within this time no email */
const READING_TIME = 45_000;

type Author = Pick<Viewer, "id" | "role">;
const person = { select: { email: true, blockedAt: true, deletedAt: true } } as const;

/** The conversation when the message is still unread and both accounts are active: otherwise nobody can answer */
async function findUnread(author: Author, partnerId: string, seq: number) {
  const toSeeker = author.role === "EMPLOYER";
  const pair = toSeeker ? { employerId: author.id, seekerId: partnerId } : { employerId: partnerId, seekerId: author.id };
  const conversation = await db.conversation.findUnique({
    where: { employerId_seekerId: pair },
    select: { id: true, lastSeq: true, employerReadSeq: true, seekerReadSeq: true, employer: person, seeker: person },
  });
  if (!conversation || (toSeeker ? conversation.seekerReadSeq : conversation.employerReadSeq) >= seq) return null;
  const { id, lastSeq, employer, seeker } = conversation;
  if ([employer, seeker].some(({ blockedAt, deletedAt }) => blockedAt || deletedAt)) return null;
  return { id, lastSeq, email: (toSeeker ? seeker : employer).email };
}

/**
 * Tells the person a message was written to, unless they have read it by then: on their phones first, then by email.
 * It waits first, so call it after the response. Errors are logged, never thrown.
 */
export async function notifyMessage(author: Author, partnerId: string, seq: number) {
  await Promise.all([pushMessage(author, partnerId, seq), emailMessage(author, partnerId, seq)]);
}

/** Of several messages in a row only the last one is announced */
async function pushMessage(author: Author, partnerId: string, seq: number) {
  if (!pushSender.configured) return;
  try {
    await sleep(GLANCE_TIME);
    const unread = await findUnread(author, partnerId, seq);
    if (unread?.lastSeq === seq) await pushNewMessage(partnerId, author.id);
  } catch (e) {
    console.error("Could not push a new message", describeError(e));
  }
}

/** At most once an hour for one conversation, and a few times a day for one person */
async function emailMessage(author: Author, partnerId: string, seq: number) {
  if (!mailer.configured) return;
  try {
    await sleep(READING_TIME);
    const unread = await findUnread(author, partnerId, seq);
    if (!unread?.email) return;

    const side = `${unread.id}:${partnerId}`;
    if (await checkLimits([["messageEmailHour", side], ["messageEmailDay", partnerId]], "tooManyRequests")) return;
    try {
      await mailer.send(buildMessageEmail({ to: unread.email, link: `${appUrl()}/${defaultLocale}/my/messages/${author.id}`, lang: defaultLocale, idempotencyKey: `message/${side}/${seq}` }));
    } catch (e) {
      // The next message tries again
      await Promise.all([giveBack("messageEmailHour", side), giveBack("messageEmailDay", partnerId)]);
      throw e;
    }
  } catch (e) {
    console.error("Could not email about a new message", describeError(e));
  }
}
