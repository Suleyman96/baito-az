import { radius, size, spacing } from "@baito/tokens";
import { Pressable, StyleSheet } from "react-native";

import { useTheme } from "@/theme/theme";

import { Text } from "./text";

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

export function Chip({ label, selected, onPress }: ChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      aria-pressed={selected}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? colors.actionStrong : colors.actionQuiet },
        pressed && styles.pressed,
      ]}
    >
      <Text variant="label" color={selected ? "onActionStrong" : "onActionQuiet"}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: size.touchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.small,
    justifyContent: "center",
  },
  pressed: { opacity: 0.7 },
});
