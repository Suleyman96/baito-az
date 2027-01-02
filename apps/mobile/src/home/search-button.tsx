import { radius, spacing } from "@baito/tokens";
import { Pressable, StyleSheet } from "react-native";

import { Icon } from "@/components/icon";
import { Text } from "@/components/text";
import { useTheme } from "@/theme/theme";

/** Looks like a search field and opens the search */
export function SearchButton({ label, placeholder, onPress }: { label: string; placeholder: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.search, { backgroundColor: colors.surfaceMuted }, pressed && styles.pressed]}
    >
      <Icon name="search" size={22} color={colors.textPrimary} strokeWidth={2} />
      <Text color="textSecondary" style={styles.searchText}>
        {placeholder}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 58,
    paddingHorizontal: 18,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
  },
  searchText: { flex: 1 },
  pressed: { opacity: 0.7 },
});
