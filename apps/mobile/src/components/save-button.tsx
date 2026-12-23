import { useStrings } from "@/i18n";
import { useSavedJobs } from "@/jobs/saved-jobs";
import { useTheme } from "@/theme/theme";

import { IconButton } from "./icon-button";

export function SaveButton({ jobId, raised }: { jobId: string; raised?: boolean }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const { savedIds, toggleSaved } = useSavedJobs();
  const saved = savedIds.has(jobId);
  return (
    <IconButton
      icon="heart"
      label={saved ? strings.saved.remove : strings.saved.add}
      raised={raised}
      filled={saved}
      color={saved ? colors.accent : undefined}
      onPress={() => toggleSaved(jobId)}
    />
  );
}
