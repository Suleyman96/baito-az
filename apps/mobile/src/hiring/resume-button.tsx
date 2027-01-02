import { useMutation } from "@tanstack/react-query";
import { spacing } from "@baito/tokens";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";

import { ApiError, errorText } from "@/api/errors";
import type { ReceivedApplicationDetail } from "@/api/responses";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Text } from "@/components/text";
import { useStrings, type Strings } from "@/i18n";
import { formatFileSize } from "@/jobs/format-job";
import { useTheme } from "@/theme/theme";

import { forgetResumes, openResume, saveResume } from "./open-resume";

function problemText(error: unknown, strings: Strings): string {
  // Not one of the server's: the phone could not show or keep the file
  if (!(error instanceof ApiError)) return strings.hiring.resumeFailed;
  return error.code === "NOT_FOUND" ? strings.hiring.resumeGone : errorText(error, strings);
}

/** The applicant's CV, which opens outside of this screen */
export function ResumeButton({ resume }: { resume: NonNullable<ReceivedApplicationDetail["resume"]> }) {
  const strings = useStrings();
  const { hiring: texts } = strings;
  const { colors } = useTheme();
  const opening = useMutation({ mutationFn: () => openResume(resume) });
  const saving = useMutation({ mutationFn: () => saveResume(resume) });
  useEffect(() => forgetResumes, []);
  const error = saving.error ?? opening.error;

  return (
    <View style={styles.resume}>
      <View style={styles.file}>
        <Icon name="file" size={24} color={colors.textLink} />
        <View style={styles.details}>
          <Text weight="600">{resume.fileName}</Text>
          <Text variant="small" color="textSecondary">
            {formatFileSize(resume.size, strings)}
          </Text>
        </View>
      </View>
      <Button
        variant="quiet"
        label={texts.openResume}
        busy={opening.isPending}
        onPress={() => {
          saving.reset();
          opening.mutate();
        }}
      />
      {error && (
        <Text variant="small" color="textError" accessibilityRole="alert">
          {problemText(error, strings)}
        </Text>
      )}
      {opening.data === false && (
        <>
          <Text variant="small" accessibilityLiveRegion="polite">
            {saving.data ? texts.resumeSaved : texts.resumeNoApp}
          </Text>
          {!saving.data && (
            <Button variant="quiet" label={texts.saveResume} busy={saving.isPending} onPress={() => saving.mutate()} />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  resume: { gap: spacing.sm },
  file: { flexDirection: "row", gap: spacing.sm },
  details: { flex: 1, gap: 2 },
});
