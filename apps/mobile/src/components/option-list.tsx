import { size, spacing } from "@baito/tokens";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { Input } from "./input";
import { Text } from "./text";

export type Option<Value> = { value: Value; label: string };

type OptionListProps<Value> = {
  options: Option<Value>[];
  isSelected: (value: Value) => boolean;
  onPress: (option: Option<Value>) => void;
  searchLabel: string;
  /** Any number can be chosen, not just one */
  multiple?: boolean;
};

const plainLetters: Record<string, string> = { ı: "i", ə: "e", ş: "s", ç: "c", ğ: "g", ö: "o", ü: "u" };

/** "Şəki" is also found as "seki", as many people type without Azerbaijani letters */
export function foldForSearch(text: string): string {
  return text
    .replace(/[İI]/g, "i")
    .toLowerCase()
    .replace(/[ıəşçğöü]/g, (letter) => plainLetters[letter] ?? letter)
    .trim();
}

/** A long list to choose from, with a field that shortens it */
export function OptionList<Value extends string | number | null>({
  options,
  isSelected,
  onPress,
  searchLabel,
  multiple = false,
}: OptionListProps<Value>) {
  const strings = useStrings();
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const shown = options.filter(({ label }) => foldForSearch(label).includes(foldForSearch(text)));

  return (
    <View style={styles.container}>
      <Input
        icon="search"
        label={searchLabel}
        placeholder={searchLabel}
        clearLabel={strings.discover.clearSearch}
        value={text}
        onChangeText={setText}
        autoCorrect={false}
      />
      <FlatList
        data={shown}
        extraData={isSelected}
        keyExtractor={({ value }) => String(value)}
        keyboardShouldPersistTaps="handled"
        style={styles.list}
        renderItem={({ item }) => {
          const selected = isSelected(item.value);
          return (
            <Pressable
              accessibilityRole={multiple ? "checkbox" : "radio"}
              accessibilityState={{ checked: selected }}
              aria-checked={selected}
              accessibilityLabel={item.label}
              onPress={() => onPress(item)}
              style={({ pressed }) => [
                styles.option,
                { borderBottomColor: colors.borderSubtle },
                pressed && styles.pressed,
              ]}
            >
              <Text weight={selected ? "700" : "500"} style={styles.label}>
                {item.label}
              </Text>
              {selected && <Icon name="check" size={22} color={colors.textLink} strokeWidth={2.25} />}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Text color="textSecondary" style={styles.empty}>
            {strings.filters.notFound}
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexShrink: 1, paddingTop: spacing.xs, paddingHorizontal: spacing.lg },
  // The sheet keeps its height while the list gets shorter
  list: { height: 420, flexShrink: 1, marginTop: spacing.xs },
  option: {
    minHeight: size.touchTarget + 4,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
  },
  label: { flex: 1 },
  empty: { paddingVertical: spacing.xl, textAlign: "center" },
  pressed: { opacity: 0.6 },
});
