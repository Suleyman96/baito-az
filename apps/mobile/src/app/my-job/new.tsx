import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** A new job; ?from= copies one of the own jobs */
export default function NewJobScreen() {
  return <Screen back title={useStrings().ownJobs.newTitle}>{null}</Screen>;
}
