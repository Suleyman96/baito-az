import type { ColorName } from "@baito/tokens";

import type { Strings } from "@/i18n";

const looks: Record<keyof Strings["offers"]["status"], { background: ColorName; text: ColorName }> = {
  PENDING: { background: "statusNewBackground", text: "statusNewText" },
  ACCEPTED: { background: "statusAcceptedBackground", text: "statusAcceptedText" },
  DECLINED: { background: "statusViewedBackground", text: "statusViewedText" },
  CANCELLED: { background: "statusViewedBackground", text: "statusViewedText" },
  UNKNOWN: { background: "statusViewedBackground", text: "statusViewedText" },
};

/** As this version of the app knows it; a status that was added later is UNKNOWN */
export const knownOfferStatus = (status: string) =>
  Object.hasOwn(looks, status) ? (status as keyof typeof looks) : "UNKNOWN";

export const offerLook = (status: string) => looks[knownOfferStatus(status)];
