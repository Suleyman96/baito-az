import { radius, spacing, type CategoryName } from "@baito/tokens";
import { Pressable, StyleSheet } from "react-native";

import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { Text } from "./text";

type CategoryTileProps = {
  category: CategoryName;
  selected: boolean;
  onPress: () => void;
};

export function CategoryTile({ category, selected, onPress }: CategoryTileProps) {
  const strings = useStrings();
  const tint = useTheme().category(category);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: tint.background, borderColor: selected ? tint.foreground : tint.background },
        pressed && styles.pressed,
      ]}
    >
      <Icon category={category} size={28} color={tint.foreground} />
      <Text variant="small" weight="700" maxFontSizeMultiplier={1.3}>
        {strings.category[category]}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    minWidth: 98,
    minHeight: 92,
    padding: 10,
    gap: spacing.sm,
    justifyContent: "space-between",
    borderRadius: radius.tile,
    borderWidth: 2,
  },
  pressed: { opacity: 0.7 },
});
