import type { ReceivedOffer } from "@/api/responses";
import { useStrings } from "@/i18n";

import { OfferContent } from "./offer-content";

/** Employers are shown under their company's name */
export const employerName = ({ employer }: ReceivedOffer) => employer.company?.name ?? employer.name;

/** Who offers what, and the user's answer */
export function OfferDetails({ offer }: { offer: ReceivedOffer }) {
  const { offers: texts } = useStrings();
  return (
    <OfferContent
      offer={offer}
      person={{ name: employerName(offer), avatar: offer.employer.avatar }}
      statusTexts={texts.status}
      replyLabel={texts.yourReply}
    />
  );
}
