import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** One application to an own job */
export default function ReceivedApplicationScreen() {
  return <Screen back title={useStrings().hiring.applicationTitle}>{null}</Screen>;
}
