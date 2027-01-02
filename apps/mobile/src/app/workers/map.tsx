import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** The workers on the map */
export default function WorkersMapScreen() {
  return <Screen back title={useStrings().workers.mapTitle}>{null}</Screen>;
}
