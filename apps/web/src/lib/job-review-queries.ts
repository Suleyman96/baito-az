import "server-only";
import { db } from "@/lib/db";
import { reviewed } from "@/lib/jobs";
import { markRead } from "@/server/services/notifications";

/** The employer opened the list of their jobs, which shows every decision of an admin. Returns how many were new. */
export const markReviewsSeen = (employerId: string) => markRead({ id: employerId }, reviewed);

/** Number of approved or rejected jobs since the employer last opened their list (menu badge). */
export const getUnseenReviewCount = (employerId: string) => db.notification.count({ where: { ...reviewed, userId: employerId, readAt: null } });
