import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** The offers the employer sent */
export default function SentOffersScreen() {
  return <Screen back title={useStrings().workers.sentTitle}>{null}</Screen>;
}
