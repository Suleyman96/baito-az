import { radius, size, spacing, type ColorName } from "@baito/tokens";
import { Pressable, StyleSheet, type PressableProps } from "react-native";

import { useTheme } from "@/theme/theme";

import { Text } from "./text";

type ButtonVariant = "primary" | "strong" | "quiet" | "link";

type ButtonProps = Omit<PressableProps, "children" | "style"> & {
  label: string;
  variant?: ButtonVariant;
};

const textColors: Record<ButtonVariant, ColorName> = {
  primary: "onActionPrimary",
  strong: "onActionStrong",
  quiet: "onActionQuiet",
  link: "textLink",
};

export function Button({ label, variant = "primary", disabled, ...props }: ButtonProps) {
  const { colors } = useTheme();

  function backgroundColor(pressed: boolean) {
    if (variant === "link") return undefined;
    if (disabled) return colors.surfaceMuted;
    if (variant === "primary") return pressed ? colors.actionPrimaryPressed : colors.actionPrimary;
    return variant === "strong" ? colors.actionStrong : colors.actionQuiet;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      style={({ pressed }) => [
        variant === "link" ? styles.link : styles.button,
        { backgroundColor: backgroundColor(pressed) },
        pressed && variant !== "primary" && styles.pressed,
      ]}
      {...props}
    >
      <Text
        variant={variant === "link" ? "label" : "bodyStrong"}
        color={disabled ? "textSecondary" : textColors[variant]}
        style={styles.label}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: size.button,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  link: { minHeight: size.touchTarget, minWidth: size.touchTarget, alignItems: "flex-end", justifyContent: "center" },
  label: { textAlign: "center" },
  pressed: { opacity: 0.7 },
});
