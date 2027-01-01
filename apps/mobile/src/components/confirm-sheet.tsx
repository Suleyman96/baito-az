import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";

import { BottomSheet } from "./bottom-sheet";
import { Button } from "./button";
import { Text } from "./text";

type ConfirmSheetProps = {
  visible: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  /** Instead of "Cancel", which says nothing where the question is about cancelling */
  keepLabel?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
};

/** Asks before something that cannot be taken back */
export function ConfirmSheet({ visible, title, text, confirmLabel, keepLabel, busy, error, onConfirm, onClose }: ConfirmSheetProps) {
  const strings = useStrings();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} closeLabel={strings.filters.close}>
      <View style={styles.content}>
        <Text color="textSecondary">{text}</Text>
        {error && (
          <Text color="textError" accessibilityRole="alert">
            {error}
          </Text>
        )}
        <Button label={confirmLabel} busy={busy} onPress={onConfirm} />
        <Button label={keepLabel ?? strings.profile.cancel} variant="quiet" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm, paddingTop: spacing.xs, paddingHorizontal: spacing.lg },
});
