import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** The list of workers, with search and filters */
export default function WorkersScreen() {
  return <Screen back title={useStrings().workers.title}>{null}</Screen>;
}
