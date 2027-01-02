import "server-only";
import type { PushTokenBody } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { describeError } from "@/server/log";
import { pushSender } from "@/server/push/sender";
import { newMessageText, pushText } from "@/server/push/texts";
import { DEVICE_GONE, MAX_PUSH_MESSAGES, MAX_PUSH_RECEIPTS, type PushMessage } from "@/server/push/types";
import { fail, ok, type Result, type Viewer } from "./result";

// Push messages to phones. A token belongs to one login and is deleted with it by the database: at logout, when the
// device is removed, when the user is blocked or the account deleted. Tokens are never logged.

const MINUTE = 60 * 1000;
/** A notification that could not be pushed in this time is only in the list */
const PUSH_WITHIN = 60 * MINUTE;
const RECEIPT_AFTER = 15 * MINUTE;
/** The push service forgets receipts after a day */
const RECEIPT_KEPT = 24 * 60 * MINUTE;
const BATCH = 500;

/** Sets the token of this login. It replaces the login's earlier one, and leaves the login that had it before. */
export async function setPushToken({ id: userId, sessionId }: Pick<Viewer, "id" | "sessionId">, { token, platform, locale }: PushTokenBody): Promise<Result<null>> {
  return db.$transaction(async (tx) => {
    // Locked, so the login cannot end or get a second token meanwhile
    const [session] = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Session" WHERE "id" = ${sessionId} AND "userId" = ${userId} FOR UPDATE`;
    if (!session) return fail("UNAUTHENTICATED");
    await tx.devicePushToken.deleteMany({ where: { sessionId, token: { not: token } } });
    const data = { userId, sessionId, platform, locale };
    await tx.devicePushToken.upsert({ where: { token }, create: { token, ...data }, update: data });
    return ok(null);
  });
}

const pushSelect = {
  id: true, type: true,
  application: { select: { id: true, status: true, job: { select: { title: true } } } },
  offer: { select: { id: true, job: { select: { title: true } } } },
  job: { select: { id: true, title: true } },
  user: { select: { role: true, blockedAt: true, deletedAt: true, pushTokens: { select: { token: true, locale: true, session: { select: { expiresAt: true } } } } } },
} as const satisfies Prisma.NotificationSelect;

function toMessages({ id, type, application, offer, job, user }: Prisma.NotificationGetPayload<{ select: typeof pushSelect }>, now: Date): PushMessage[] {
  // An admin has no app: a login from before they became one is not used any more
  if (user.blockedAt || user.deletedAt || user.role === "ADMIN") return [];
  const jobTitle = (application?.job ?? offer?.job ?? job)?.title ?? null;
  const data = {
    notificationId: id,
    type,
    ...(application ? { applicationId: application.id } : {}),
    ...(offer ? { offerId: offer.id } : {}),
    ...(job ? { jobId: job.id } : {}),
  };
  return user.pushTokens.flatMap(({ token, locale, session }) => {
    const text = session.expiresAt > now ? pushText(locale, { type, jobTitle, applicationStatus: application?.status }) : null;
    return text ? [{ to: token, ...text, data, threadId: id }] : [];
  });
}

/**
 * Pushes the new notifications that match, each at most once whoever asks and how often. Run it after the answer:
 * it never throws. A failed message is not repeated, because it may have arrived; the app's list has it anyway.
 */
export async function sendPush(which: Pick<Prisma.NotificationWhereInput, "sendKey" | "type">) {
  if (!pushSender.configured) return;
  try {
    const now = new Date();
    const open = { ...which, pushedAt: null, readAt: null, createdAt: { gt: new Date(now.getTime() - PUSH_WITHIN) } };
    const claimed = await db.notification.updateManyAndReturn({ where: open, data: { pushedAt: now }, select: { id: true } });
    const messages: PushMessage[] = [];
    for (let i = 0; i < claimed.length; i += BATCH) {
      const rows = await db.notification.findMany({ where: { id: { in: claimed.slice(i, i + BATCH).map(({ id }) => id) } }, select: pushSelect });
      messages.push(...rows.flatMap((row) => toMessages(row, now)));
    }
    for (let i = 0; i < messages.length; i += MAX_PUSH_MESSAGES) await sendBatch(messages.slice(i, i + MAX_PUSH_MESSAGES));
  } catch (error) {
    console.error("Sending push messages failed:", describeError(error));
  }
  await checkPushReceipts();
}

/**
 * Tells someone's phones that a message of `writerId` waits in their conversation. There is no row in the list of
 * notifications for it: the conversations count their own unread messages. Never throws.
 */
export async function pushNewMessage(readerId: string, writerId: string) {
  if (!pushSender.configured) return;
  try {
    const tokens = await db.devicePushToken.findMany({
      where: { userId: readerId, user: { blockedAt: null, deletedAt: null, role: { not: "ADMIN" } }, session: { expiresAt: { gt: new Date() } } },
      select: { token: true, locale: true },
    });
    const messages = tokens.map(({ token, locale }) => ({ to: token, ...newMessageText(locale), data: { type: "NEW_MESSAGE", chatUserId: writerId }, threadId: `chat-${writerId}`, tag: `chat-${writerId}` }));
    for (let i = 0; i < messages.length; i += MAX_PUSH_MESSAGES) await sendBatch(messages.slice(i, i + MAX_PUSH_MESSAGES));
  } catch (error) {
    console.error("Sending push messages failed:", describeError(error));
  }
  await checkPushReceipts();
}

async function sendBatch(messages: PushMessage[]) {
  const sentAt = new Date();
  try {
    const results = await pushSender.send(messages);
    const tickets: { id: string; token: string }[] = [];
    const gone: string[] = [];
    results.forEach((result, i) => {
      if ("id" in result) tickets.push({ id: result.id, token: messages[i].to });
      else if (result.error === DEVICE_GONE) gone.push(messages[i].to);
      else console.error("A push message was refused:", result.error);
    });
    await forgetTokens(gone.map((token) => ({ token, sentAt })));
    // A token that was deleted meanwhile takes no ticket
    const known = await db.devicePushToken.findMany({ where: { token: { in: tickets.map(({ token }) => token) } }, select: { token: true } });
    const left = new Set(known.map(({ token }) => token));
    await db.pushTicket.createMany({ data: tickets.filter(({ token }) => left.has(token)), skipDuplicates: true });
  } catch (error) {
    // The other batches are still tried
    console.error("Sending push messages failed:", describeError(error));
  }
}

/** Not a token that was registered again since: then the phone has the app back. */
async function forgetTokens(gone: { token: string; sentAt: Date }[]) {
  for (const { token, sentAt } of gone) await db.devicePushToken.deleteMany({ where: { token, updatedAt: { lte: sentAt } } });
}

/**
 * Asks what became of earlier messages and deletes the tokens of phones that are gone. Runs after every sending and
 * daily. Never throws; what fails now is asked again next time, as long as the push service still knows it.
 */
export async function checkPushReceipts(now = new Date()): Promise<{ checked: number; failed: boolean }> {
  if (!pushSender.configured) return { checked: 0, failed: false };
  try {
    await db.pushTicket.deleteMany({ where: { createdAt: { lte: new Date(now.getTime() - RECEIPT_KEPT) } } });
    const tickets = await db.pushTicket.findMany({
      where: { createdAt: { lte: new Date(now.getTime() - RECEIPT_AFTER) } },
      orderBy: { createdAt: "asc" },
      take: MAX_PUSH_RECEIPTS,
    });
    if (tickets.length === 0) return { checked: 0, failed: false };
    const receipts = await pushSender.receipts(tickets.map(({ id }) => id));
    const answered = tickets.filter(({ id }) => receipts.has(id));
    const errors = new Set(answered.flatMap(({ id }) => receipts.get(id)!.error ?? []));
    errors.delete(DEVICE_GONE);
    // For example wrong keys of Apple or Google: someone must repair it
    if (errors.size > 0) console.error("Push messages were not delivered:", [...errors].join(", "));
    await forgetTokens(answered.filter(({ id }) => receipts.get(id)!.error === DEVICE_GONE).map(({ token, createdAt }) => ({ token, sentAt: createdAt })));
    await db.pushTicket.deleteMany({ where: { id: { in: answered.map(({ id }) => id) } } });
    return { checked: answered.length, failed: false };
  } catch (error) {
    console.error("Checking push messages failed:", describeError(error));
    return { checked: 0, failed: true };
  }
}
