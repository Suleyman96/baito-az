import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { Chip } from "./chip";
import { FormNote } from "./form-note";
import { Text } from "./text";

type ChoiceFieldProps<Value extends string> = {
  label: string;
  options: { value: Value; label: string }[];
  value: Value | null;
  onChange: (value: Value) => void;
  hint?: string;
  error?: string;
};

/** One of a few choices that are all in sight */
export function ChoiceField<Value extends string>({ label, options, value, onChange, hint, error }: ChoiceFieldProps<Value>) {
  return (
    <View style={styles.field}>
      <Text variant="label" weight="600">
        {label}
      </Text>
      <View style={styles.options}>
        {options.map((option) => (
          <Chip key={option.value} label={option.label} selected={option.value === value} onPress={() => onChange(option.value)} />
        ))}
      </View>
      <FormNote hint={hint} error={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6, marginTop: spacing.md },
  options: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
});
