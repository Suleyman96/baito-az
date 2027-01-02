import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

/** The employer's own jobs */
export default function MyJobsScreen() {
  return <Screen title={useStrings().ownJobs.title}>{null}</Screen>;
}
