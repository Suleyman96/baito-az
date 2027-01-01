import type { Notification } from "@baito/contracts";
import type { Dictionary } from "@/i18n/dictionaries";
import { t } from "./format";

type Events = Dictionary["notifications"]["events"];

/** The answer to an application is named, as it is now; one that was taken back is only "changed" */
function eventOf({ type, application, rejectReason }: Notification): keyof Events {
  if (type === "JOB_REJECTED" && rejectReason) return "JOB_REJECTED_REASON";
  if (type !== "APPLICATION_STATUS") return type;
  const status = application?.status;
  return status === "ACCEPTED" || status === "REVIEWED" || status === "REJECTED" ? status : type;
}

export function notificationText(notification: Notification, { events }: Dictionary["notifications"]) {
  const text = events[eventOf(notification)];
  // Without a name the sentence would have a hole
  if (text.includes("{name}") && !notification.actorName) return events.UNKNOWN;
  return t(text, { name: notification.actorName ?? "", reason: notification.rejectReason ?? "" });
}

/** The page that shows more about it, after /{lang}. Opening that page also marks the notification as read. */
export function notificationPath({ type, application, job }: Notification) {
  switch (type) {
    case "NEW_APPLICATION":
    case "APPLICATION_WITHDRAWN":
      return application ? `/my/applications/${application.id}` : "/my/applications";
    case "APPLICATION_STATUS":
    case "JOB_CLOSED":
      return "/my/applications";
    case "NEW_OFFER":
    case "OFFER_REPLY":
    case "OFFER_CANCELLED":
      return "/my/offers";
    case "NEW_JOB":
      return job ? `/jobs/${job.id}` : "/jobs";
    default:
      return "/my/jobs";
  }
}
