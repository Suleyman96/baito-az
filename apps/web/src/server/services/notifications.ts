import "server-only";
import { connection } from "next/server";
import type { Notification, NotificationsPage, ReadNotificationsBody } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { companySelect, toCompany } from "./job-view";
import { readCursor, toPage, type PageQuery } from "./pages";
import { personSelect, toPerson } from "./person-view";
import { ok, type Result, type Viewer } from "./result";

// The list of what happened, for both sides. Everything is read through the notification's own user, and a
// notification says who, which job and which status, and why a job was rejected: never an address, a contact, a CV or
// what the other side wrote

type Person = Pick<Viewer, "id">;

const jobSelect = { select: { id: true, title: true } } as const;
const notificationSelect = {
  id: true, type: true, userId: true, readAt: true, createdAt: true,
  application: { select: { id: true, status: true, user: { select: { name: true } }, job: { select: { ...jobSelect.select, company: { select: companySelect } } } } },
  offer: { select: { id: true, status: true, employerId: true, employer: { select: personSelect }, worker: { select: { name: true } }, job: jobSelect } },
  job: { select: { ...jobSelect.select, status: true, rejectReason: true } },
} as const satisfies Prisma.NotificationSelect;
type Row = Prisma.NotificationGetPayload<{ select: typeof notificationSelect }>;

/** The other side: the company for the job seeker, the person for the employer */
function actorName({ type, userId, application, offer }: Row): string | null {
  if (application) return type === "APPLICATION_STATUS" ? toCompany(application.job.company).name : application.user.name;
  if (!offer) return null;
  if (type === "OFFER_REPLY" || userId === offer.employerId) return offer.worker.name;
  const employer = toPerson(offer.employer);
  return employer.company?.name ?? employer.name;
}

function toNotification(row: Row): Notification {
  const { id, type, readAt, createdAt, application, offer } = row;
  const job = application?.job ?? offer?.job ?? row.job;
  return {
    id,
    type,
    read: readAt !== null,
    createdAt: createdAt.toISOString(),
    actorName: actorName(row),
    job: job && { id: job.id, title: job.title },
    rejectReason: type === "JOB_REJECTED" && row.job?.status === "REJECTED" ? row.job.rejectReason : null,
    application: application && { id: application.id, status: application.status },
    offer: offer && { id: offer.id, status: offer.status },
  };
}

/** How many of the viewer's notifications are unread: the number on the bell */
export const countUnread = ({ id }: Person) => db.notification.count({ where: { userId: id, readAt: null } });

/** The viewer's notifications, newest first. */
export async function listNotifications(viewer: Person, query: PageQuery): Promise<Result<NotificationsPage>> {
  const cursor = readCursor(query);
  if (!cursor.ok) return cursor;
  const after = cursor.data;
  const [rows, unreadCount] = await Promise.all([
    db.notification.findMany({
      where: { userId: viewer.id, ...(after ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      select: notificationSelect,
    }),
    countUnread(viewer),
  ]);
  return ok({ ...toPage(rows, query.limit, (row) => row, toNotification), unreadCount });
}

/**
 * Marks the viewer's notifications as read, those that match. Returns how many were unread.
 *
 * Next.js also makes a page in advance, when a link to it is on the screen. That stops here, because nobody has seen
 * the page yet. So a page calls this before anything else that it marks as seen.
 */
export async function markRead({ id }: Person, which: Omit<Prisma.NotificationWhereInput, "userId" | "readAt"> = {}) {
  await connection();
  const { count } = await db.notification.updateMany({ where: { ...which, userId: id, readAt: null }, data: { readAt: new Date() } });
  return count;
}

/** Some of the viewer's notifications, or all. Ids of someone else are ignored. */
export async function readNotifications(viewer: Person, body: ReadNotificationsBody): Promise<Result<{ unreadCount: number }>> {
  const which = "ids" in body ? { id: { in: body.ids } } : {};
  // Offers have their own mark, which the number next to them in the menu counts
  const unreadOffers = (type: "NEW_OFFER" | "OFFER_REPLY") => ({ notifications: { some: { ...which, type: { in: [type, "OFFER_CANCELLED" as const] }, userId: viewer.id, readAt: null } } });
  const seenAt = new Date();
  await db.jobOffer.updateMany({ where: { workerId: viewer.id, seenAt: null, ...unreadOffers("NEW_OFFER") }, data: { seenAt } });
  await db.jobOffer.updateMany({ where: { employerId: viewer.id, replySeenAt: null, ...unreadOffers("OFFER_REPLY") }, data: { replySeenAt: seenAt } });
  await markRead(viewer, which);
  return ok({ unreadCount: await countUnread(viewer) });
}
