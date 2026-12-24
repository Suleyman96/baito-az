import { radius, spacing } from "@baito/tokens";
import { Pressable, StyleSheet } from "react-native";

import { useStrings } from "@/i18n";
import { categoryLook } from "@/jobs/categories";
import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { Text } from "./text";

type CategoryTileProps = {
  /** The API's name for it */
  slug: string;
  onPress: () => void;
};

export function CategoryTile({ slug, onPress }: CategoryTileProps) {
  const strings = useStrings();
  const category = categoryLook(slug);
  const tint = useTheme().category(category);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: tint.background },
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
    padding: spacing.sm,
    gap: spacing.sm,
    justifyContent: "space-between",
    borderRadius: radius.tile,
  },
  pressed: { opacity: 0.7 },
});
