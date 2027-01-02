import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import type { OwnJob } from "@/api/responses";
import { BottomSheet } from "@/components/bottom-sheet";
import { Button } from "@/components/button";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatMoment } from "@/jobs/format-job";

type FoundSheetProps = {
  /** null: closed */
  job: OwnJob | null;
  onKeep: (job: OwnJob) => void;
  onSendAgain: () => void;
  onClose: () => void;
};

/** The answer to an earlier request was lost, and the job is there */
export function FoundSheet({ job, onKeep, onSendAgain, onClose }: FoundSheetProps) {
  const strings = useStrings();
  const { ownJobs: texts } = strings;
  return (
    <BottomSheet visible={job !== null} onClose={onClose} title={texts.foundTitle} closeLabel={strings.filters.close}>
      {job && (
        <View style={styles.content}>
          <Text color="textSecondary">{fill(texts.foundText, { title: job.title, date: formatMoment(job.createdAt, strings) })}</Text>
          <Button label={texts.foundKeep} onPress={() => onKeep(job)} />
          <Button variant="quiet" label={texts.foundSendAgain} onPress={onSendAgain} />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ content: { gap: spacing.md } });
