import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { Button } from "./button";
import { Text } from "./text";

type FormFooterProps = {
  error: string | null;
  submitLabel: string;
  busy: boolean;
  onSubmit: () => void;
};

/** The button that sends a form, with what went wrong above it */
export function FormFooter({ error, submitLabel, busy, onSubmit }: FormFooterProps) {
  return (
    <View style={styles.footer}>
      {error && (
        <Text color="textError" accessibilityRole="alert" accessibilityLiveRegion="assertive">
          {error}
        </Text>
      )}
      <Button label={submitLabel} busy={busy} onPress={onSubmit} />
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { gap: spacing.sm, marginTop: spacing.xl },
});
