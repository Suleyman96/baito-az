import type { FieldErrorKey, Resume } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorText, fieldErrorText } from "@/api/errors";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { Icon } from "@/components/icon";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate, formatFileSize } from "@/jobs/format-job";
import { useTheme } from "@/theme/theme";

import { useSetResume } from "./queries";
import { chooseResume } from "./resume-file";

type ResumeFieldProps = {
  resume: Resume | null;
  hint: string;
  /** What the form around it says about the CV, for example that one is needed */
  error?: string;
  /** Offers to remove the CV, not only to replace it */
  removable?: boolean;
  onChange?: () => void;
};

/** The user's CV, and a button that sends a new one from the phone's files */
export function ResumeField({ resume, hint, error, removable = false, onChange }: ResumeFieldProps) {
  const strings = useStrings();
  const texts = strings.resume;
  const { colors } = useTheme();
  const upload = useSetResume();
  const removal = useSetResume();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<FieldErrorKey | null>(null);
  const shownError = problem
    ? fieldErrorText(problem, strings)
    : upload.error
      ? errorText(upload.error, strings)
      : error;

  async function choose() {
    setProblem(null);
    upload.reset();
    const choice = await chooseResume();
    if (!choice) return;
    if ("problem" in choice) return setProblem(choice.problem);
    upload.mutate(choice.file, { onSuccess: onChange });
  }

  function askToRemove() {
    setProblem(null);
    upload.reset();
    removal.reset();
    setAsking(true);
  }

  return (
    <View style={[styles.field, { borderColor: shownError ? colors.borderError : colors.borderSubtle }]}>
      <View style={styles.file}>
        <Icon name="file" size={24} color={colors.textLink} />
        <View style={styles.details}>
          <Text weight="600">{resume?.fileName ?? texts.none}</Text>
          <Text variant="small" color="textSecondary">
            {resume
              ? `${formatFileSize(resume.size, strings)} · ${fill(texts.uploaded, { date: formatDate(resume.createdAt, strings).short })}`
              : hint}
          </Text>
        </View>
      </View>
      {shownError && (
        <Text variant="small" color="textError" accessibilityRole="alert">
          {shownError}
        </Text>
      )}
      <Button
        variant={resume ? "quiet" : "strong"}
        label={resume ? texts.replace : texts.upload}
        busy={upload.isPending}
        onPress={choose}
      />
      {removable && resume && (
        <View style={styles.remove}>
          <Button variant="link" label={texts.remove} disabled={upload.isPending} onPress={askToRemove} />
        </View>
      )}
      <ConfirmSheet
        visible={asking}
        title={texts.removeTitle}
        text={texts.removeText}
        confirmLabel={texts.remove}
        busy={removal.isPending}
        error={removal.error && errorText(removal.error, strings)}
        onConfirm={() => removal.mutate(null, { onSuccess: () => setAsking(false) })}
        onClose={() => setAsking(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.tile, borderWidth: 1 },
  file: { flexDirection: "row", gap: spacing.sm },
  details: { flex: 1, gap: 2 },
  remove: { alignItems: "center", marginVertical: -spacing.xs },
});
