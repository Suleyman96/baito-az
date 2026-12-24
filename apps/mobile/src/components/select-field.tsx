import { radius, size, spacing } from "@baito/tokens";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { BottomSheet } from "./bottom-sheet";
import { Button } from "./button";
import { FormNote } from "./form-note";
import { Icon } from "./icon";
import { Text } from "./text";

type SelectFieldProps = {
  label: string;
  /** What is chosen, in words; empty when nothing is */
  value: string;
  hint?: string;
  error?: string;
  /** Any number can be chosen: the sheet stays open and gets a button that closes it */
  multiple?: boolean;
  /** The choices, shown in a sheet */
  children: (close: () => void) => ReactNode;
};

/** A field whose value is chosen from a list instead of typed */
export function SelectField({ label, value, hint, error, multiple = false, children }: SelectFieldProps) {
  const { form, filters } = useStrings();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <View style={styles.field}>
      <Text variant="label" weight="600" accessible={false} aria-hidden>
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || form.choose}`}
        accessibilityHint={error ?? hint}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.value,
          { backgroundColor: colors.surfaceMuted, borderColor: error ? colors.borderError : colors.surfaceMuted },
          pressed && styles.pressed,
        ]}
      >
        <Text color={value ? "textPrimary" : "textPlaceholder"} style={styles.text}>
          {value || form.choose}
        </Text>
        <Icon name="chevron" size={20} color={colors.textPlaceholder} />
      </Pressable>
      <FormNote hint={hint} error={error} />
      <BottomSheet
        visible={open}
        onClose={close}
        title={label}
        closeLabel={filters.close}
        footer={multiple && <Button label={filters.done} onPress={close} />}
      >
        {children(close)}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6, marginTop: spacing.md },
  value: {
    minHeight: size.input,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    borderWidth: 2,
  },
  text: { flex: 1 },
  pressed: { opacity: 0.7 },
});
