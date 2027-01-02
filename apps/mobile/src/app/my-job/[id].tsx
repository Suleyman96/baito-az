import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** Changes one of the own jobs */
export default function EditJobScreen() {
  return <Screen back title={useStrings().ownJobs.editTitle}>{null}</Screen>;
}
