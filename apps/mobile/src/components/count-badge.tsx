import { radius } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { useTheme } from "@/theme/theme";

import { Text } from "./text";

export const shortCount = (count: number) => (count > 99 ? "99+" : String(count));

/** A small number on a coloured ground. What it counts is said by the control it belongs to */
export function CountBadge({ count }: { count: number }) {
  const { colors } = useTheme();
  if (count === 0) return null;
  return (
    <View style={[styles.badge, { backgroundColor: colors.actionPrimary }]} aria-hidden>
      <Text variant="caption" weight="700" color="onActionPrimary" maxFontSizeMultiplier={1.2}>
        {shortCount(count)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
