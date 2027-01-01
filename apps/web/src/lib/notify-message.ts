import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { defaultLocale } from "@/i18n/config";
import { db } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { appUrl, buildMessageEmail } from "@/lib/notification-email";
import { describeError } from "@/server/log";
import { checkLimits, giveBack } from "@/server/services/rate-limit";
import type { Viewer } from "@/server/services/result";

/** Whoever has the conversation open reads a new message within this time and needs no email */
const READING_TIME = 45_000;

/**
 * Emails the person a message was written to, unless they have read it by then: at most once an hour for one
 * conversation, and a few times a day for one person. It waits first, so call it after the response.
 * Errors are logged, never thrown.
 */
export async function notifyMessage(author: Pick<Viewer, "id" | "role">, partnerId: string, seq: number) {
  if (!mailer.configured) return;
  const toSeeker = author.role === "EMPLOYER";
  const pair = toSeeker ? { employerId: author.id, seekerId: partnerId } : { employerId: partnerId, seekerId: author.id };
  const person = { select: { email: true, blockedAt: true, deletedAt: true } } as const;
  try {
    await sleep(READING_TIME);
    const conversation = await db.conversation.findUnique({
      where: { employerId_seekerId: pair },
      select: { id: true, employerReadSeq: true, seekerReadSeq: true, employer: person, seeker: person },
    });
    if (!conversation || (toSeeker ? conversation.seekerReadSeq : conversation.employerReadSeq) >= seq) return;
    const { employer, seeker } = conversation;
    const reader = toSeeker ? seeker : employer;
    // Nobody can answer once either account is blocked or deleted
    if (!reader.email || [employer, seeker].some(({ blockedAt, deletedAt }) => blockedAt || deletedAt)) return;

    const side = `${conversation.id}:${partnerId}`;
    if (await checkLimits([["messageEmailHour", side], ["messageEmailDay", partnerId]], "tooManyRequests")) return;
    try {
      await mailer.send(buildMessageEmail({ to: reader.email, link: `${appUrl()}/${defaultLocale}/my/messages/${author.id}`, lang: defaultLocale, idempotencyKey: `message/${side}/${seq}` }));
    } catch (e) {
      // The next message tries again
      await Promise.all([giveBack("messageEmailHour", side), giveBack("messageEmailDay", partnerId)]);
      throw e;
    }
  } catch (e) {
    console.error("Could not email about a new message", describeError(e));
  }
}
