import { z } from "zod";
import { dateTimeSchema, idSchema, pageOf } from "./common";
import { APPLICATION_STATUSES, NOTIFICATION_TYPES, OFFER_STATUSES } from "./enums";

/**
 * The app writes the text from `type` and the parts below; parts a type does not use are null.
 * New types will be added: an app that does not know one reads UNKNOWN and shows a general text.
 */
export const notificationSchema = z.object({
  id: idSchema,
  type: z.enum([...NOTIFICATION_TYPES, "UNKNOWN"]).catch("UNKNOWN"),
  read: z.boolean(),
  createdAt: dateTimeSchema,
  /** Who did it: the applicant's name, or the company's. null for what happened to a `job`: JOB_ARCHIVED, JOB_APPROVED, JOB_REJECTED, JOB_CLOSED, NEW_JOB */
  actorName: z.string().nullable(),
  job: z.object({ id: idSchema, title: z.string() }).nullable(),
  /** JOB_REJECTED: the reviewer's reason, as long as the job is still rejected. null when they gave none, and for other types */
  rejectReason: z.string().nullable(),
  /** With their status now, which can be newer than the notification */
  application: z.object({ id: idSchema, status: z.enum(APPLICATION_STATUSES) }).nullable(),
  offer: z.object({ id: idSchema, status: z.enum(OFFER_STATUSES) }).nullable(),
});
export type Notification = z.output<typeof notificationSchema>;

/** Newest first */
export const notificationsPageSchema = pageOf(notificationSchema).extend({ unreadCount: z.number().int().nonnegative() });
export type NotificationsPage = z.output<typeof notificationsPageSchema>;

/** Some notifications, or all of them. Ids that are not the user's are ignored */
export const readNotificationsBodySchema = z.union([z.object({ ids: z.array(idSchema).min(1).max(100) }), z.object({ all: z.literal(true) })]);
export type ReadNotificationsBody = z.input<typeof readNotificationsBodySchema>;

export const readNotificationsSchema = z.object({ unreadCount: z.number().int().nonnegative() });
