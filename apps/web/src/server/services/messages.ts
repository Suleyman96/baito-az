import "server-only";
import { cleanText } from "@baito/contracts/validation-rules";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { MESSAGE_MAX, type MessageErrorKey } from "@/lib/messages";
import { checkLimits, giveBack } from "./rate-limit";
import { fail, ok, type Viewer } from "./result";

// What an employer and a job seeker write to each other. The first message needs an accepted application or offer
// between them. Once there is one, the conversation stays open whatever happens to the job or the answer, so that
// people can still settle practical things. Only a blocked or deleted account ends it. No one else can read it:
// admins see the copy that comes with a report (reportChat)

type Person = Pick<Viewer, "id" | "role">;

/** Messages in one answer; older ones are asked for */
export const MESSAGES_PER_PAGE = 50;

const pairOf = (viewer: Person, partnerId: string) => (viewer.role === "EMPLOYER" ? { employerId: viewer.id, seekerId: partnerId } : { employerId: partnerId, seekerId: viewer.id });
type Pair = ReturnType<typeof pairOf>;

const canWrite = (viewer: Person) => viewer.role !== "ADMIN";

const partnerSelect = { id: true, name: true, avatarId: true, blockedAt: true, deletedAt: true, company: { select: { name: true } } } as const satisfies Prisma.UserSelect;
type PartnerRow = Prisma.UserGetPayload<{ select: typeof partnerSelect }>;
const toPartner = ({ id, name, avatarId, blockedAt, deletedAt, company }: PartnerRow) => ({ id, name: (!deletedAt && company?.name) || name, avatarId, active: !blockedAt && !deletedAt });

/** The accepted applications and offers between employers and job seekers, the newest first, each with its job's name */
async function findAgreements(where: Partial<Pair>) {
  const [applications, offers] = await Promise.all([
    db.application.findMany({
      where: { status: "ACCEPTED", userId: where.seekerId, job: { company: { ownerId: where.employerId } } },
      select: { userId: true, updatedAt: true, job: { select: { title: true, company: { select: { ownerId: true } } } } },
    }),
    db.jobOffer.findMany({
      where: { status: "ACCEPTED", workerId: where.seekerId, employerId: where.employerId },
      select: { workerId: true, employerId: true, respondedAt: true, createdAt: true, job: { select: { title: true } } },
    }),
  ]);
  return [
    ...applications.map(({ userId, updatedAt, job }) => ({ seekerId: userId, employerId: job.company.ownerId, at: updatedAt, title: job.title as string | null })),
    ...offers.map((offer) => ({ seekerId: offer.workerId, employerId: offer.employerId, at: offer.respondedAt ?? offer.createdAt, title: offer.job?.title ?? null })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
}

const messageSelect = { seq: true, fromEmployer: true, text: true, createdAt: true, clientKey: true } as const satisfies Prisma.MessageSelect;
type MessageRow = Prisma.MessageGetPayload<{ select: typeof messageSelect }>;
const toMessage = (viewer: Person, { seq, fromEmployer, text, createdAt, clientKey }: MessageRow) => {
  const mine = fromEmployer === (viewer.role === "EMPLOYER");
  return { seq, mine, text, createdAt, /** Only for their own, to find the one that is being sent */ clientKey: mine ? clientKey : null };
};
export type ChatMessage = ReturnType<typeof toMessage>;

/** Everyone the viewer can write to or has written with: the latest message first, then those without one. */
export async function listChats(viewer: Person) {
  if (!canWrite(viewer)) return [];
  const employer = viewer.role === "EMPLOYER";
  const own = employer ? { employerId: viewer.id } : { seekerId: viewer.id };
  const [conversations, agreements] = await Promise.all([
    db.conversation.findMany({
      where: { ...own, lastSeq: { gt: 0 } },
      orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }],
      select: {
        lastSeq: true, employerReadSeq: true, seekerReadSeq: true,
        employer: { select: partnerSelect },
        seeker: { select: partnerSelect },
        messages: { orderBy: { seq: "desc" }, take: 1, select: messageSelect },
      },
    }),
    findAgreements(own),
  ]);
  const titles = new Map<string, string>();
  const agreed = new Map<string, Date>();
  for (const each of agreements) {
    const id = employer ? each.seekerId : each.employerId;
    if (!agreed.has(id)) agreed.set(id, each.at);
    if (each.title && !titles.has(id)) titles.set(id, each.title);
  }

  const chats = conversations.map((row) => {
    const partner = toPartner(employer ? row.seeker : row.employer);
    const [last] = row.messages;
    return { partner, jobTitle: titles.get(partner.id) ?? null, unread: row.lastSeq - (employer ? row.employerReadSeq : row.seekerReadSeq), last: last ? toMessage(viewer, last) : null };
  });
  const known = new Set(chats.map(({ partner }) => partner.id));
  const others = await db.user.findMany({ where: { id: { in: [...agreed.keys()].filter((id) => !known.has(id)) }, blockedAt: null, deletedAt: null }, select: partnerSelect });
  const order = [...agreed.keys()];
  others.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return [...chats, ...others.map((row) => ({ partner: toPartner(row), jobTitle: titles.get(row.id) ?? null, unread: 0, last: null }))];
}

/**
 * One conversation: its newest messages, those after a number (for a page that is open) or those before one.
 * NOT_FOUND: they have nothing to do with each other. It marks nothing as read.
 */
export async function getChat(viewer: Person, partnerId: string, { after, before }: { after?: number; before?: number } = {}) {
  if (!canWrite(viewer)) return fail("NOT_FOUND");
  const pair = pairOf(viewer, partnerId);
  const seq = after !== undefined ? { gt: after } : before !== undefined ? { lt: before } : undefined;
  const [partner, conversation] = await Promise.all([
    db.user.findUnique({ where: { id: partnerId }, select: partnerSelect }),
    db.conversation.findUnique({
      where: { employerId_seekerId: pair },
      select: {
        lastSeq: true, employerReadSeq: true, seekerReadSeq: true,
        messages: { where: { seq }, orderBy: { seq: after === undefined ? "desc" : "asc" }, take: MESSAGES_PER_PAGE, select: messageSelect },
      },
    }),
  ]);
  if (!partner) return fail("NOT_FOUND");
  if (!conversation && (await findAgreements(pair)).length === 0) return fail("NOT_FOUND");
  const messages = (conversation?.messages ?? []).map((row) => toMessage(viewer, row)).sort((a, b) => a.seq - b.seq);
  return ok({
    partner: toPartner(partner),
    canSend: !partner.blockedAt && !partner.deletedAt,
    messages,
    lastSeq: conversation?.lastSeq ?? 0,
    readSeq: (viewer.role === "EMPLOYER" ? conversation?.employerReadSeq : conversation?.seekerReadSeq) ?? 0,
  });
}

/** The job that brought the two together, for the top of the conversation */
export const getChatJobTitle = async (viewer: Person, partnerId: string) => (await findAgreements(pairOf(viewer, partnerId))).find(({ title }) => title)?.title ?? null;

const refuse = (error: MessageErrorKey) => ({ ok: false as const, error });

/**
 * Saves a message. `clientKey` names it: the same one sent again, after a lost answer or a double click, is saved once, and the answer says `again`.
 * There is no limit on how much people write; messageMinute only stops programs.
 */
export async function sendMessage(viewer: Person, partnerId: string, { text: typed, clientKey }: { text: string; clientKey: string }): Promise<{ ok: true; seq: number; again: boolean } | { ok: false; error: MessageErrorKey }> {
  if (!canWrite(viewer)) return refuse("closed");
  const text = cleanText(typed);
  if (!text) return refuse("empty");
  if (text.length > MESSAGE_MAX) return refuse("tooLong");
  if (!/^[\w-]{8,64}$/.test(clientKey)) return refuse("failed");
  const pair = pairOf(viewer, partnerId);
  const fromEmployer = viewer.role === "EMPLOYER";

  const limited = await checkLimits([["messageMinute", viewer.id]], "tooManyRequests");
  if (limited) return refuse("tooManyRequests");

  const outcome = await db.$transaction(async (tx) => {
    // Locked in one order, so two people writing at once never wait for each other in a circle. An account that is
    // being deleted is finished before, and then refused here, or it clears this message too (softDeleteUser)
    const people = await tx.$queryRaw<{ active: boolean }[]>`
      SELECT "blockedAt" IS NULL AND "deletedAt" IS NULL AS "active" FROM "User"
      WHERE "id" IN (${pair.employerId}, ${pair.seekerId}) ORDER BY "id" FOR SHARE`;
    if (people.length < 2 || people.some(({ active }) => !active)) return "closed";

    const where = { employerId_seekerId: pair };
    if (!(await tx.conversation.findUnique({ where, select: { id: true } }))) {
      const [application, offer] = await Promise.all([
        tx.application.findFirst({ where: { status: "ACCEPTED", userId: pair.seekerId, job: { company: { ownerId: pair.employerId } } }, select: { id: true } }),
        tx.jobOffer.findFirst({ where: { status: "ACCEPTED", workerId: pair.seekerId, employerId: pair.employerId }, select: { id: true } }),
      ]);
      if (!application && !offer) return "closed";
      // Both may write the first message in the same moment
      await tx.conversation.createMany({ data: pair, skipDuplicates: true });
    }
    // The conversation's row is locked from here on, which gives every message its own number
    const { id, lastSeq } = await tx.conversation.update({ where, data: { lastSeq: { increment: 1 }, lastMessageAt: new Date() }, select: { id: true, lastSeq: true } });
    const earlier = await tx.message.findUnique({ where: { conversationId_fromEmployer_clientKey: { conversationId: id, fromEmployer, clientKey } }, select: { seq: true } });
    if (earlier) {
      const last = await tx.message.findFirstOrThrow({ where: { conversationId: id }, orderBy: { seq: "desc" }, select: { seq: true, createdAt: true } });
      await tx.conversation.update({ where, data: { lastSeq: last.seq, lastMessageAt: last.createdAt } });
      return { seq: earlier.seq, again: true };
    }
    await tx.message.create({ data: { conversationId: id, seq: lastSeq, fromEmployer, text, clientKey } });
    // Their own message is not unread for them. One that came just before stays unread until it is shown
    await tx.conversation.updateMany({ where: { ...pair, [fromEmployer ? "employerReadSeq" : "seekerReadSeq"]: lastSeq - 1 }, data: { [fromEmployer ? "employerReadSeq" : "seekerReadSeq"]: lastSeq } });
    return { seq: lastSeq, again: false };
  });

  if (outcome === "closed") return refuse("closed");
  if (outcome.again) await giveBack("messageMinute", viewer.id);
  return { ok: true, ...outcome };
}

/** The viewer has seen everything up to this number. Never goes back. changed: whether something was unread. */
export async function markChatRead(viewer: Person, partnerId: string, seq: number): Promise<{ changed: boolean }> {
  if (!canWrite(viewer)) return { changed: false };
  const mine = viewer.role === "EMPLOYER" ? "employerReadSeq" : "seekerReadSeq";
  const { count } = await db.conversation.updateMany({ where: { ...pairOf(viewer, partnerId), lastSeq: { gte: seq }, [mine]: { lt: seq } }, data: { [mine]: seq } });
  return { changed: count > 0 };
}

/** Conversations with something new in them (header and menu) */
export async function countUnreadChats(viewer: Person): Promise<number> {
  if (!canWrite(viewer)) return 0;
  const { lastSeq } = db.conversation.fields;
  return db.conversation.count({ where: viewer.role === "EMPLOYER" ? { employerId: viewer.id, employerReadSeq: { lt: lastSeq } } : { seekerId: viewer.id, seekerReadSeq: { lt: lastSeq } } });
}
