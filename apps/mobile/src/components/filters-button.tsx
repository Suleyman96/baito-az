import { radius, size } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { fill, useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { Text } from "./text";

/** Next to a search field: opens the filters, and shows how many are set */
export function FiltersButton({ count, onPress }: { count: number; onPress: () => void }) {
  const { filters } = useStrings();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? fill(filters.openWithCount, { count }) : filters.open}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: colors.actionStrong }, pressed && styles.pressed]}
    >
      <Icon name="filters" size={22} color={colors.onActionStrong} strokeWidth={2} />
      {count > 0 && (
        <View style={[styles.badge, { backgroundColor: colors.actionPrimary, borderColor: colors.background }]}>
          <Text variant="caption" weight="700" color="onActionPrimary" maxFontSizeMultiplier={1}>
            {count}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: size.input,
    height: size.input,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 5,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
});
