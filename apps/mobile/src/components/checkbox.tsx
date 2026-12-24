import { radius, size, spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { useTheme } from "@/theme/theme";

import { FormNote } from "./form-note";
import { Icon } from "./icon";
import { Text } from "./text";

type CheckboxProps = { label: string; checked: boolean; hint?: string; error?: string; onPress: () => void };

export function Checkbox({ label, checked, hint, error, onPress }: CheckboxProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        aria-checked={checked}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        onPress={onPress}
        style={({ pressed }) => [styles.checkbox, pressed && styles.pressed]}
      >
        <View
          style={[
            styles.box,
            { borderColor: error ? colors.borderError : checked ? colors.actionPrimary : colors.borderControl },
            checked && { backgroundColor: colors.actionPrimary },
          ]}
        >
          {checked && <Icon name="check" size={18} color={colors.onActionPrimary} strokeWidth={3} />}
        </View>
        <Text variant="label" weight="500" style={styles.label}>
          {label}
        </Text>
      </Pressable>
      <FormNote hint={hint} error={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginTop: spacing.md },
  checkbox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: size.touchTarget },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.small / 2,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { flex: 1 },
  pressed: { opacity: 0.7 },
});
