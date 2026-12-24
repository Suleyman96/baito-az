import type { ColorName } from "@baito/tokens";

import type { Strings } from "@/i18n";

type StatusLook = { background: ColorName; text: ColorName };

const looks: Record<keyof Strings["applicationStatus"], StatusLook> = {
  NEW: { background: "statusNewBackground", text: "statusNewText" },
  REVIEWED: { background: "statusReviewBackground", text: "statusReviewText" },
  ACCEPTED: { background: "statusAcceptedBackground", text: "statusAcceptedText" },
  REJECTED: { background: "statusRejectedBackground", text: "statusRejectedText" },
  WITHDRAWN: { background: "statusViewedBackground", text: "statusViewedText" },
  UNKNOWN: { background: "statusViewedBackground", text: "statusViewedText" },
};

/** The status of an application as this version of the app knows it; one that was added later is UNKNOWN */
export const knownStatus = (status: string) =>
  Object.hasOwn(looks, status) ? (status as keyof typeof looks) : "UNKNOWN";

export const statusLook = (status: string): StatusLook => looks[knownStatus(status)];

/** The server's rule: also after being accepted, but not once the employer refused or the work is done */
export const canWithdraw = (status: string, jobStatus?: string) =>
  status !== "WITHDRAWN" && status !== "REJECTED" && jobStatus !== "COMPLETED";

/** After withdrawing, the user can apply to the job again */
export const canApply = (application: { status: string } | null) => application === null || application.status === "WITHDRAWN";
