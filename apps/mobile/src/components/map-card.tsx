import { radius, spacing } from "@baito/tokens";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { IconButton } from "./icon-button";

type MapCardProps = { /** All of it as one sentence, for screen readers */ label: string; onPress: () => void; onClose: () => void; children: ReactNode };

/** Over the bottom of the map: what the chosen pin is about. A press opens its page */
export function MapCard({ label, onPress, onClose, children }: MapCardProps) {
  const { filters } = useStrings();
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} accessibilityLiveRegion="polite">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
      <IconButton icon="close" label={filters.close} onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    padding: spacing.xs,
    borderRadius: radius.card,
    boxShadow: "0 6px 20px rgba(11, 27, 51, 0.25)",
  },
  main: { flex: 1, flexDirection: "row", gap: spacing.sm, padding: spacing.xxs },
  pressed: { opacity: 0.6 },
});
