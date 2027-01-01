import "server-only";
import type { Offer, OffersPage } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { hireJobSelect } from "@/lib/hire-queries";
import { canCancelOffer } from "@/lib/hires";
import { notificationKey } from "@/lib/notification-key";
import { OFFERS_PER_DAY, type OfferErrorKey } from "@/lib/job-offers";
import { getListedIds, jobSummarySelect, toJobSummary } from "./job-view";
import { markRead } from "./notifications";
import { readCursor, toPage, type PageQuery } from "./pages";
import { personSelect, toPerson } from "./person-view";
import { fail, failForm, ok, type Failure, type Result, type Viewer } from "./result";

// Job offers: an employer writes to a job seeker from their public profile, who accepts or declines

type Person = Pick<Viewer, "id" | "role">;
const DAY = 24 * 60 * 60 * 1000;

/** Why the viewer may not write to this person at all, whatever the offer says. */
export function senderProblem(viewer: Person, workerId: string): Failure<OfferErrorKey> | null {
  if (viewer.id === workerId) return failForm("FORBIDDEN", "ownProfile");
  return viewer.role === "EMPLOYER" ? null : failForm("FORBIDDEN", "employersOnly");
}

/**
 * An employer's offer to the job seeker `workerId` (the text is already checked): never to themselves, only to a
 * job seeker whose profile is public, and, if a job is named, only one of the employer's own open jobs.
 * After its answer the caller runs notifyOffer(id).
 */
export async function sendOffer(viewer: Person, workerId: string, { message, jobId }: { message: string; jobId: string | null }): Promise<Result<{ id: string }, OfferErrorKey>> {
  const notAllowed = senderProblem(viewer, workerId);
  if (notAllowed) return notAllowed;

  const worker = await db.user.findFirst({
    where: { id: workerId, role: "SEEKER", blockedAt: null, deletedAt: null, workerProfile: { visible: true } },
    select: { id: true },
  });
  if (!worker) return failForm("NOT_FOUND", "notAvailable");
  if (jobId) {
    const job = await db.job.findFirst({ where: { id: jobId, status: "ACTIVE", expiresAt: { gt: new Date() }, company: { ownerId: viewer.id } }, select: { id: true } });
    if (!job) return fail("VALIDATION", { jobId: "jobInvalid" });
  }

  return db.$transaction(async (tx) => {
    // One offer of an employer at a time, so a double click or two tabs cannot get past the two checks below
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${viewer.id} FOR UPDATE`;
    // One open offer per employer, job seeker and job
    const open = await tx.jobOffer.findFirst({ where: { employerId: viewer.id, workerId, jobId, status: "PENDING" }, select: { id: true } });
    if (open) return failForm("CONFLICT", "alreadySent");
    const recent = await tx.jobOffer.count({ where: { employerId: viewer.id, createdAt: { gte: new Date(Date.now() - DAY) } } });
    if (recent >= OFFERS_PER_DAY) return failForm("RATE_LIMITED", "tooMany");
    const { id } = await tx.jobOffer.create({ data: { employerId: viewer.id, workerId, jobId, message }, select: { id: true } });
    await tx.notification.create({ data: { type: "NEW_OFFER", sendKey: notificationKey.newOffer(id), offerId: id, userId: workerId } });
    return ok({ id });
  });
}

/** An offer waiting for an answer counts only while its employer may use the site; after unblocking it is back */
export const notFromBlocked = { OR: [{ status: { not: "PENDING" } }, { employer: { blockedAt: null, deletedAt: null } }] } satisfies Prisma.JobOfferWhereInput;

/**
 * The job seeker accepts or declines an offer they received. Only once, and only the recipient. After its answer the
 * caller runs notifyOfferReply(offerId).
 */
export async function replyToOffer(viewer: Pick<Viewer, "id">, offerId: string, { status, reply }: { status: "ACCEPTED" | "DECLINED"; reply: string | null }): Promise<Result<null, OfferErrorKey>> {
  const replied = await db.$transaction(async (tx) => {
    const { count } = await tx.jobOffer.updateMany({
      where: { id: offerId, workerId: viewer.id, status: "PENDING", ...notFromBlocked },
      data: { status, reply, respondedAt: new Date() },
    });
    if (count === 0) return false;
    const { employerId } = await tx.jobOffer.findUniqueOrThrow({ where: { id: offerId }, select: { employerId: true } });
    await tx.notification.create({ data: { type: "OFFER_REPLY", sendKey: notificationKey.offerReply(offerId), offerId, userId: employerId } });
    return true;
  });
  if (replied) return ok(null);
  const answered = await db.jobOffer.findFirst({ where: { id: offerId, workerId: viewer.id }, select: { id: true } });
  return failForm(answered ? "CONFLICT" : "NOT_FOUND", "offerClosed");
}

/**
 * Either side calls off an offer that was accepted (rules: canCancelOffer). It is new again for the other side, who is
 * also told. After its answer the caller runs notifyOfferCancelled(offerId).
 */
export async function cancelOffer(viewer: Pick<Viewer, "id">, offerId: string): Promise<Result<null, OfferErrorKey>> {
  const cancelled = await db.$transaction(async (tx) => {
    const offer = await tx.jobOffer.findFirst({
      where: { id: offerId, status: "ACCEPTED", OR: [{ workerId: viewer.id }, { employerId: viewer.id }] },
      select: { status: true, employerId: true, workerId: true, createdAt: true, respondedAt: true, job: { select: hireJobSelect } },
    });
    if (!offer || !canCancelOffer(offer, new Date())) return false;
    const byWorker = offer.workerId === viewer.id;
    // Both at once: the second finds it cancelled
    const { count } = await tx.jobOffer.updateMany({ where: { id: offerId, status: "ACCEPTED" }, data: { status: "CANCELLED", ...(byWorker ? { replySeenAt: null } : { seenAt: null }) } });
    if (count === 0) return false;
    await tx.notification.create({ data: { type: "OFFER_CANCELLED", sendKey: notificationKey.offerCancelled(offerId), offerId, userId: byWorker ? offer.employerId : offer.workerId } });
    return true;
  });
  return cancelled ? ok(null) : failForm("CONFLICT", "offerClosed");
}

const offerSelect = {
  id: true, message: true, status: true, reply: true, respondedAt: true, seenAt: true, createdAt: true,
  employer: { select: personSelect },
  job: { select: { ...hireJobSelect, ...jobSummarySelect } },
} as const satisfies Prisma.JobOfferSelect;

function toOffer({ seenAt, employer, job, ...offer }: Prisma.JobOfferGetPayload<{ select: typeof offerSelect }>, listed: Set<string>): Offer {
  const { id, name, avatar, company } = toPerson(employer);
  return {
    ...offer,
    isNew: seenAt === null,
    employer: { id, name, avatar, company },
    job: job && toJobSummary(job, listed.has(job.id)),
    canCancel: canCancelOffer({ ...offer, job }, new Date()),
    respondedAt: offer.respondedAt?.toISOString() ?? null,
    createdAt: offer.createdAt.toISOString(),
  };
}

/** Marks these offers as seen by the job seeker, and the notifications about them as read */
async function markSeen(viewer: Pick<Viewer, "id">, ids: string[]) {
  await db.jobOffer.updateMany({ where: { id: { in: ids }, workerId: viewer.id, seenAt: null }, data: { seenAt: new Date() } });
  await markRead(viewer, { type: { in: ["NEW_OFFER", "OFFER_CANCELLED"] }, offerId: { in: ids } });
}

/** Offers the job seeker received, newest first. What is returned counts as seen from then on. */
export async function listReceivedOffers(viewer: Person, query: PageQuery): Promise<Result<OffersPage>> {
  if (viewer.role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");
  const cursor = readCursor(query);
  if (!cursor.ok) return cursor;
  const after = cursor.data;
  const rows = await db.jobOffer.findMany({
    where: { workerId: viewer.id, AND: [notFromBlocked, ...(after ? [{ OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] }] : [])] },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: query.limit + 1,
    select: offerSelect,
  });
  const listed = await getListedIds(rows.flatMap(({ job }) => (job ? [job.id] : [])));
  const page = toPage(rows, query.limit, (row) => row, (row) => toOffer(row, listed));
  await markSeen(viewer, page.items.map(({ id }) => id));
  return ok(page);
}

/** One offer the job seeker received, after they answered it. */
export async function getReceivedOffer(viewer: Person, id: string): Promise<Result<Offer>> {
  await markSeen(viewer, [id]);
  const row = await db.jobOffer.findFirst({ where: { id, workerId: viewer.id }, select: offerSelect });
  return row ? ok(toOffer(row, await getListedIds(row.job ? [row.job.id] : []))) : fail("NOT_FOUND");
}
