import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** Sends an offer to a worker */
export default function OfferWorkScreen() {
  return <Screen back title={useStrings().workers.offerTitle}>{null}</Screen>;
}
