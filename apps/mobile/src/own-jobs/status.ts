import type { ColorName } from "@baito/tokens";

type StatusLook = { background: ColorName; text: ColorName };

const looks = {
  PENDING: { background: "statusReviewBackground", text: "statusReviewText" },
  ACTIVE: { background: "statusAcceptedBackground", text: "statusAcceptedText" },
  CLOSED: { background: "statusViewedBackground", text: "statusViewedText" },
  REJECTED: { background: "statusRejectedBackground", text: "statusRejectedText" },
  COMPLETED: { background: "statusAcceptedBackground", text: "statusAcceptedText" },
  ARCHIVED: { background: "statusViewedBackground", text: "statusViewedText" },
  /** A status newer than the app */
  UNKNOWN: { background: "statusViewedBackground", text: "statusViewedText" },
} satisfies Record<string, StatusLook>;

export const knownJobStatus = (status: string) => (Object.hasOwn(looks, status) ? (status as keyof typeof looks) : "UNKNOWN");
export const jobStatusLook = (status: string): StatusLook => looks[knownJobStatus(status)];
