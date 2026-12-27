import "server-only";
import type { ReportReason, ReportTarget } from "@baito/contracts";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { justStarted, visible } from "./job-search";
import { checkLimits } from "./rate-limit";
import { fail, ok, type Result, type Viewer } from "./result";

// Complaints about a job, a person, a review or an offer. Only admins read them: nothing that the reported person
// sees changes or says that there is one, and no answer names who reported.

type Person = Pick<Viewer, "id" | "role">;
export type NewReport = { targetType: ReportTarget; targetId: string; reason: ReportReason; details: string | null };

/** Whose content is reported; null when the viewer cannot see it, so it may not even exist for them */
async function findResponsible(viewer: Person, type: ReportTarget, id: string): Promise<{ id: string } | null> {
  switch (type) {
    case "JOB": {
      // Also one that is not listed any more, for people who had to do with it
      const now = new Date();
      const known: Prisma.JobWhereInput[] = [
        visible(now),
        justStarted(now),
        { applications: { some: { userId: viewer.id } } },
        { savedBy: { some: { userId: viewer.id } } },
        { offers: { some: { workerId: viewer.id } } },
        { company: { ownerId: viewer.id } },
      ];
      const job = await db.job.findFirst({ where: { id, OR: known }, select: { company: { select: { ownerId: true } } } });
      return job && { id: job.company.ownerId };
    }
    case "USER":
      return db.user.findFirst({ where: { id, role: { not: "ADMIN" }, blockedAt: null, deletedAt: null }, select: { id: true } });
    case "REVIEW": {
      // On a public page, or about the viewer
      const known = { OR: [{ subject: { blockedAt: null, deletedAt: null } }, { subjectId: viewer.id }] };
      const review = await db.review.findFirst({ where: { id, ...known }, select: { authorId: true } });
      return review && { id: review.authorId };
    }
    case "OFFER": {
      // The two people it is between: the offer is the employer's text, the answer the job seeker's
      const offer = await db.jobOffer.findFirst({
        where: { id, OR: [{ workerId: viewer.id }, { employerId: viewer.id }] },
        select: { employerId: true, workerId: true, reply: true },
      });
      if (!offer) return null;
      return { id: viewer.id === offer.employerId && offer.reply ? offer.workerId : offer.employerId };
    }
  }
}

const TARGET_FIELD = { JOB: "jobId", USER: "reportedUserId", REVIEW: "reviewId", OFFER: "offerId" } as const satisfies Record<ReportTarget, string>;

/**
 * Saves a report. Reporting the same thing again changes nothing and is not counted. NOT_FOUND: the viewer cannot
 * see it. targetId "invalid": it is their own.
 */
export async function createReport(viewer: Person, { targetType, targetId, reason, details }: NewReport): Promise<Result<null, "invalid" | "tooManyRequests">> {
  const target = { [TARGET_FIELD[targetType]]: targetId };
  if (await db.report.findFirst({ where: { reporterId: viewer.id, ...target }, select: { id: true } })) return ok(null);

  const responsible = await findResponsible(viewer, targetType, targetId);
  if (!responsible) return fail("NOT_FOUND");
  if (responsible.id === viewer.id) return fail("VALIDATION", { targetId: "invalid" });
  const limited = await checkLimits([["reportHour", viewer.id], ["reportDay", viewer.id]], "tooManyRequests");
  if (limited) return limited;

  try {
    await db.report.create({ data: { reporterId: viewer.id, targetType, ...target, reason, details } });
  } catch (e) {
    if (!(e instanceof Prisma.PrismaClientKnownRequestError)) throw e;
    // P2002: sent twice at once. P2003: it was deleted in this moment
    if (e.code === "P2003") return fail("NOT_FOUND");
    if (e.code !== "P2002") throw e;
  }
  return ok(null);
}

/** How many of the reported person's messages the admins get to see */
export const REPORTED_MESSAGES = 20;

/**
 * Reports the other person of a conversation, with a copy of their latest messages: admins cannot open conversations.
 * There is one report per person and reporter, so reporting again brings the earlier one up to date and reopens it.
 */
export async function reportChat(viewer: Person, partnerId: string, { reason, details }: Pick<NewReport, "reason" | "details">): Promise<Result<null, "tooManyRequests">> {
  const byEmployer = viewer.role === "EMPLOYER";
  const pair = byEmployer ? { employerId: viewer.id, seekerId: partnerId } : { employerId: partnerId, seekerId: viewer.id };
  const messages = await db.message.findMany({
    where: { conversation: pair, fromEmployer: !byEmployer, text: { not: null } },
    orderBy: { seq: "desc" },
    take: REPORTED_MESSAGES,
    select: { text: true },
  });
  // Without messages there is nothing here to report; the person has a page for that
  if (messages.length === 0) return fail("NOT_FOUND");
  const limited = await checkLimits([["reportHour", viewer.id], ["reportDay", viewer.id]], "tooManyRequests");
  if (limited) return limited;

  const report = { reason, details, messageText: messages.reverse().map(({ text }) => text).join("\n\n") };
  await db.report.upsert({
    where: { reportedUserId_reporterId: { reportedUserId: partnerId, reporterId: viewer.id } },
    create: { reporterId: viewer.id, targetType: "USER", reportedUserId: partnerId, ...report },
    update: { ...report, status: "OPEN", handledAt: null, createdAt: new Date() },
  });
  return ok(null);
}

// ---- For admins

export const REPORT_LIST_LIMIT = 100;
const personSelect = { id: true, name: true, blockedAt: true, deletedAt: true } as const satisfies Prisma.UserSelect;

/** Open reports, the oldest first, or handled ones, the latest first. */
export async function listReports(viewer: Person, handled: boolean) {
  if (viewer.role !== "ADMIN") return fail("FORBIDDEN");
  const where = (done: boolean) => ({ status: done ? { not: "OPEN" } : "OPEN" }) as const satisfies Prisma.ReportWhereInput;
  const [reports, openCount, handledCount] = await Promise.all([
    db.report.findMany({
      where: where(handled),
      orderBy: handled ? [{ handledAt: "desc" }, { id: "desc" }] : [{ createdAt: "asc" }, { id: "asc" }],
      take: REPORT_LIST_LIMIT,
      select: {
        id: true, targetType: true, reason: true, details: true, messageText: true, status: true, handledAt: true, createdAt: true,
        reporterId: true,
        reporter: { select: personSelect },
        job: { select: { id: true, title: true, status: true, expiresAt: true, company: { select: { owner: { select: personSelect } } } } },
        reportedUser: { select: personSelect },
        review: { select: { rating: true, comment: true, author: { select: personSelect } } },
        offer: { select: { message: true, reply: true, employer: { select: personSelect }, worker: { select: personSelect } } },
      },
    }),
    getOpenReportCount(),
    db.report.count({ where: where(true) }),
  ]);
  return ok({
    openCount,
    handledCount,
    reports: reports.map(({ reporterId, job, reportedUser, review, offer, messageText, ...report }) => {
      // An employer reports the answer to their offer, a job seeker the offer itself
      const answer = offer && offer.employer.id === reporterId;
      return {
        ...report,
        job,
        /** What the reported person wrote */
        text: review?.comment ?? (answer ? offer.reply : offer?.message) ?? messageText,
        rating: review?.rating ?? null,
        /** null when it was deleted since */
        responsible: job?.company.owner ?? reportedUser ?? review?.author ?? (answer ? offer.worker : offer?.employer) ?? null,
      };
    }),
  });
}

export const getOpenReportCount = () => db.report.count({ where: { status: "OPEN" } });

/** An admin has dealt with an open report: acted on it (RESOLVED) or found nothing wrong (DISMISSED). */
export async function handleReport(viewer: Person, id: string, status: "RESOLVED" | "DISMISSED"): Promise<Result<null>> {
  if (viewer.role !== "ADMIN") return fail("FORBIDDEN");
  const { count } = await db.report.updateMany({ where: { id, status: "OPEN" }, data: { status, handledAt: new Date() } });
  return count > 0 ? ok(null) : fail("NOT_FOUND");
}

const KEEP_HANDLED_MONTHS = 12;

/** Handled reports are kept for 12 months, long enough to notice people who are reported again. Open ones stay. */
export async function deleteOldReports(now = new Date()): Promise<number> {
  const before = new Date(now);
  before.setUTCMonth(before.getUTCMonth() - KEEP_HANDLED_MONTHS);
  const { count } = await db.report.deleteMany({ where: { status: { not: "OPEN" }, handledAt: { lt: before } } });
  return count;
}
