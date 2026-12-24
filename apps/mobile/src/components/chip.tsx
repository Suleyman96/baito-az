import { radius, size, spacing } from "@baito/tokens";
import { Pressable, StyleSheet } from "react-native";

import { useTheme } from "@/theme/theme";

import { Text } from "./text";

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** When the label is an abbreviation */
  accessibilityLabel?: string;
  /** On top of a map */
  raised?: boolean;
};

export function Chip({ label, selected, onPress, accessibilityLabel, raised = false }: ChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      aria-pressed={selected}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? colors.actionStrong : raised ? colors.surface : colors.actionQuiet },
        raised && styles.raised,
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
  raised: { borderRadius: radius.full, boxShadow: "0 2px 6px rgba(11, 27, 51, 0.16)" },
  pressed: { opacity: 0.7 },
});
