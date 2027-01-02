import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** The public profile of a worker */
export default function WorkerScreen() {
  return <Screen back title={useStrings().workers.title}>{null}</Screen>;
}
