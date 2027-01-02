import type { Href, ImperativeRouter } from "expo-router";

import type { OwnNotification } from "@/api/responses";
import type { Side } from "@/auth/side";
import type { IconName } from "@/components/icon-paths";
import { fill, type Strings } from "@/i18n";

type Events = Strings["notifications"]["events"];

/** The answer to an application is named; a status that was added after this version of the app is only "changed" */
function eventOf({ type, application, rejectReason }: OwnNotification): keyof Events {
  if (type === "JOB_REJECTED" && rejectReason) return "JOB_REJECTED_REASON";
  if (type !== "APPLICATION_STATUS") return type;
  const status = application?.status;
  return status === "ACCEPTED" || status === "REVIEWED" || status === "REJECTED" ? status : type;
}

export function notificationText(notification: OwnNotification, { notifications }: Strings): string {
  const text = notifications.events[eventOf(notification)];
  // Without a name the sentence would have a hole
  if (text.includes("{name}") && !notification.actorName) return notifications.events.UNKNOWN;
  return fill(text, { name: notification.actorName ?? "", reason: notification.rejectReason ?? "" });
}

const icons: Partial<Record<string, IconName>> = { APPLICATION_STATUS: "send", JOB_CLOSED: "send", NEW_OFFER: "briefcase", OFFER_CANCELLED: "briefcase", NEW_JOB: "search", NEW_APPLICATION: "people", APPLICATION_WITHDRAWN: "people", OFFER_REPLY: "briefcase", JOB_APPROVED: "check", JOB_REJECTED: "alert", JOB_ARCHIVED: "clock" };
export const notificationIcon = (type: string): IconName => icons[type] ?? "bell";

/** These are tabs, so what lies above the tabs is closed for it. Unsaved changes there are asked about first */
export function openNotificationScreen(router: ImperativeRouter, screen: Href) {
  if (screen === "/applications" || screen === "/my-jobs" || screen === "/hiring") router.dismissTo(screen);
  else router.navigate(screen);
}

/** What happens to the employer's own jobs */
const ownJobEvents = ["JOB_ARCHIVED", "JOB_APPROVED", "JOB_REJECTED"];

/** The screen that shows more about it. null for types that were added later. A push message does not name the application */
export function notificationScreen(type: string, jobId?: string | null, { side, applicationId }: { side?: Side; applicationId?: string | null } = {}): Href | null {
  if (type === "NEW_APPLICATION" || type === "APPLICATION_WITHDRAWN") {
    return applicationId ? { pathname: "/received/[id]", params: { id: applicationId } } : "/hiring";
  }
  if (ownJobEvents.includes(type)) return "/my-jobs";
  if (type === "OFFER_REPLY" || (type === "OFFER_CANCELLED" && side === "EMPLOYER")) return "/sent-offers";
  if (type === "NEW_JOB" && jobId) return { pathname: "/job/[id]", params: { id: jobId } };
  if (type === "APPLICATION_STATUS" || type === "JOB_CLOSED") return "/applications";
  if (type === "NEW_OFFER" || type === "OFFER_CANCELLED") return "/offers";
  return null;
}
