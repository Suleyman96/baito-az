import { useLocalSearchParams } from "expo-router";

import { useStrings } from "@/i18n";
import { JobFormScreen } from "@/own-jobs/job-form-screen";

/** A new job; ?from= copies one of the own jobs */
export default function NewJobScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <JobFormScreen key={from} title={useStrings().ownJobs.newTitle} id={from} purpose="copy" />;
}
