import { radius, size, spacing } from "@baito/tokens";
import { useState, type ReactNode, type Ref } from "react";
import { StyleSheet, TextInput, useWindowDimensions, View, type TextInputInstance, type TextInputProps } from "react-native";

import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import type { IconName } from "./icon-paths";
import { maxTextScale, useTextStyle } from "./text";

export type InputProps = Omit<TextInputProps, "ref" | "style" | "value" | "onChangeText"> & {
  /** Read by screen readers: a placeholder disappears once there is text */
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  icon?: IconName;
  /** Shows a button that empties the field; its label for screen readers */
  clearLabel?: string;
  invalid?: boolean;
  /** A field of several lines that starts with one and grows */
  compact?: boolean;
  /** A button at the end of the field */
  trailing?: ReactNode;
  ref?: Ref<TextInputInstance>;
};

export function Input({ label, icon, clearLabel, invalid = false, compact = false, trailing, value, onChangeText, onFocus, ...props }: InputProps) {
  const { colors, mode } = useTheme();
  const { lineHeight, ...textStyle } = useTextStyle("body");
  const [focused, setFocused] = useState(false);
  const textScale = Math.min(useWindowDimensions().fontScale, maxTextScale);
  // iOS keeps the height of the text that was there when the app empties the field
  const oneLine = { maxHeight: Math.max(size.touchTarget, (lineHeight ?? 0) * textScale + 2 * growingPadding) };

  return (
    <View
      style={[
        styles.field,
        {
          backgroundColor: colors.surfaceMuted,
          borderColor: focused ? colors.focusRing : invalid ? colors.borderError : colors.surfaceMuted,
        },
      ]}
    >
      {icon && <Icon name={icon} size={22} color={colors.textPrimary} strokeWidth={2} />}
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        maxFontSizeMultiplier={maxTextScale}
        placeholderTextColor={colors.textPlaceholder}
        selectionColor={colors.actionPrimary}
        keyboardAppearance={mode}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          textStyle,
          { color: colors.textPrimary },
          props.multiline && (compact ? styles.growing : styles.multiline),
          compact && value === "" && oneLine,
        ]}
        {...props}
      />
      {clearLabel && value !== "" && (
        <IconButton icon="close" label={clearLabel} onPress={() => onChangeText("")} />
      )}
      {trailing}
    </View>
  );
}

const growingPadding = 11;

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
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: size.touchTarget,
    paddingVertical: spacing.xs,
    // In a browser the frame above shows the focus; a style other than "auto" is needed for the width to count
    outlineStyle: "solid",
    outlineWidth: 0,
  },
  multiline: { minHeight: 120, maxHeight: 240, paddingVertical: spacing.sm, textAlignVertical: "top" },
  growing: { maxHeight: 132, paddingTop: growingPadding, paddingBottom: growingPadding, textAlignVertical: "center" },
});
