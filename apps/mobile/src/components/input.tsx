import { radius, size, spacing } from "@baito/tokens";
import { useState } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";

import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import type { IconName } from "./icon-paths";
import { useTextStyle } from "./text";

type InputProps = Omit<TextInputProps, "style" | "value" | "onChangeText"> & {
  /** Read by screen readers: a placeholder disappears once there is text */
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  icon?: IconName;
  /** Shows a button that empties the field; its label for screen readers */
  clearLabel?: string;
};

export function Input({ label, icon, clearLabel, value, onChangeText, ...props }: InputProps) {
  const { colors, mode } = useTheme();
  const { lineHeight, ...textStyle } = useTextStyle("body");
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.field,
        { backgroundColor: colors.surfaceMuted, borderColor: focused ? colors.focusRing : colors.surfaceMuted },
      ]}
    >
      {icon && <Icon name={icon} size={22} color={colors.textPrimary} strokeWidth={2} />}
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholderTextColor={colors.textPlaceholder}
        selectionColor={colors.actionPrimary}
        keyboardAppearance={mode}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, textStyle, { color: colors.textPrimary }]}
        {...props}
      />
      {clearLabel && value !== "" && (
        <IconButton icon="close" label={clearLabel} onPress={() => onChangeText("")} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: size.input,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    borderWidth: 2,
  },
  input: { flex: 1, minWidth: 0, minHeight: size.touchTarget, paddingVertical: spacing.xs, outlineWidth: 0 },
});
