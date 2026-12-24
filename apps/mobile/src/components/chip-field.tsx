import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { Chip } from "./chip";
import { FormNote } from "./form-note";
import type { Option } from "./option-list";
import { Text } from "./text";

type ChipFieldProps<Value> = {
  label: string;
  /** spokenLabel: when the shown one is an abbreviation */
  options: (Option<Value> & { spokenLabel?: string })[];
  isSelected: (value: Value) => boolean;
  onPress: (value: Value) => void;
  hint?: string;
  error?: string;
};

/** A few choices that all fit on the screen */
export function ChipField<Value extends string | null>({
  label,
  options,
  isSelected,
  onPress,
  hint,
  error,
}: ChipFieldProps<Value>) {
  return (
    <View style={styles.field} accessibilityLabel={label}>
      <Text variant="label" weight="600">
        {label}
      </Text>
      <View style={styles.chips}>
        {options.map(({ value, label: name, spokenLabel }) => (
          <Chip
            key={value ?? "none"}
            label={name}
            accessibilityLabel={spokenLabel}
            selected={isSelected(value)}
            onPress={() => onPress(value)}
          />
        ))}
      </View>
      <FormNote hint={hint} error={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs, marginTop: spacing.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
});
