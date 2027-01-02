import { useLocalSearchParams } from "expo-router";

import { useStrings } from "@/i18n";
import { JobFormScreen } from "@/own-jobs/job-form-screen";

/** Changes one of the own jobs */
export default function EditJobScreen() {
  const { id } = useLocalSearchParams<"/my-job/[id]">();
  return <JobFormScreen key={id} title={useStrings().ownJobs.editTitle} id={id} purpose="edit" />;
}
