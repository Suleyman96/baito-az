import { Platform, Share } from "react-native";

import { websiteUrl } from "@/api/config";
import { useLanguage, useStrings } from "@/i18n";

import { IconButton } from "./icon-button";

/** Sends the job's address on the website through any app of the phone */
export function ShareButton({ job, raised }: { job: { id: string; title: string }; raised?: boolean }) {
  const strings = useStrings();
  const url = `${websiteUrl}/${useLanguage()}/jobs/${job.id}`;
  // iOS adds the address itself; Android sends only the message
  const content = Platform.OS === "ios" ? { message: job.title, url } : { message: `${job.title}\n${url}` };
  return (
    <IconButton
      icon="share"
      label={strings.job.share}
      raised={raised}
      // Closing the phone's sheet is not a problem to report
      onPress={() => void Share.share(content, { dialogTitle: strings.job.share }).catch(() => undefined)}
    />
  );
}
