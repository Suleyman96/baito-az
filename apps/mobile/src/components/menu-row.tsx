import { size, spacing } from "@baito/tokens";
import { Pressable, StyleSheet } from "react-native";

import { fill } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { CountBadge } from "./count-badge";
import { Icon } from "./icon";
import type { IconName } from "./icon-paths";
import { Text } from "./text";

type MenuRowProps = {
  icon: IconName;
  label: string;
  /** What is set now, in words */
  value?: string;
  /** Something new behind it, and how to say that to screen readers */
  count?: number;
  countLabel?: string;
  onPress: () => void;
};

/** A line that leads to another screen */
export function MenuRow({ icon, label, value, count = 0, countLabel = "", onPress }: MenuRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `${label}. ${fill(countLabel, { count })}` : value ? `${label}: ${value}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.borderSubtle }, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} />
      <Text weight="600" style={styles.rowLabel}>
        {label}
      </Text>
      {value && <Text color="textSecondary">{value}</Text>}
      <CountBadge count={count} />
      <Icon name="chevron" size={20} color={colors.textPlaceholder} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.touchTarget + 12,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
  rowLabel: { flex: 1 },
  pressed: { opacity: 0.6 },
});
