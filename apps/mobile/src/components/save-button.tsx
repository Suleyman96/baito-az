import type { JobCard } from "@baito/contracts";

import { useRequireLogin } from "@/auth/require-login";
import { useStrings } from "@/i18n";
import { useSaveJob } from "@/jobs/saved-jobs";
import { useTheme } from "@/theme/theme";

import { IconButton } from "./icon-button";

export function SaveButton({ job, raised }: { job: Pick<JobCard, "id" | "saved">; raised?: boolean }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const requireLogin = useRequireLogin();
  const save = useSaveJob(job.id);
  const { saved } = job;
  return (
    <IconButton
      icon="heart"
      label={saved ? strings.saved.remove : strings.saved.add}
      raised={raised}
      filled={saved}
      color={saved ? colors.accent : undefined}
      onPress={() => (saved ? save.mutate(false) : requireLogin(() => save.mutate(true)))}
    />
  );
}
