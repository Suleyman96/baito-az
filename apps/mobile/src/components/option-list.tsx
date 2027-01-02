import { size, spacing } from "@baito/tokens";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { Input } from "./input";
import { Text } from "./text";

export type Option<Value> = {
  value: Value;
  label: string;
  /** Written above the first option of each group */
  group?: string;
  /** Cannot be chosen now; the label says why */
  disabled?: boolean;
};

type OptionListProps<Value> = {
  options: Option<Value>[];
  isSelected: (value: Value) => boolean;
  onPress: (option: Option<Value>) => void;
  /** Left out for a short list, which needs no search */
  searchLabel?: string;
  /** Any number can be chosen, not just one */
  multiple?: boolean;
  /** As many are chosen as may be: the others cannot be added */
  full?: boolean;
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

/** A list to choose from; a long one has a field that shortens it */
export function OptionList<Value extends string | number | null>({
  options,
  isSelected,
  onPress,
  searchLabel,
  multiple = false,
  full = false,
}: OptionListProps<Value>) {
  const strings = useStrings();
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const shown = options.filter(({ label }) => foldForSearch(label).includes(foldForSearch(text)));

  return (
    <View style={styles.container}>
      {searchLabel && (
        <Input
          icon="search"
          label={searchLabel}
          placeholder={searchLabel}
          clearLabel={strings.discover.clearSearch}
          value={text}
          onChangeText={setText}
          autoCorrect={false}
        />
      )}
      <FlatList
        data={shown}
        extraData={isSelected}
        keyExtractor={({ value }) => String(value)}
        keyboardShouldPersistTaps="handled"
        style={searchLabel ? styles.list : styles.shortList}
        renderItem={({ item, index }) => {
          const selected = isSelected(item.value);
          const disabled = item.disabled || (full && !selected);
          const startsGroup = item.group !== undefined && item.group !== shown[index - 1]?.group;
          return (
            <>
              {startsGroup && (
                <Text
                  variant="small"
                  weight="700"
                  color="textSecondary"
                  accessibilityRole="header"
                  style={styles.group}
                >
                  {item.group}
                </Text>
              )}
              <Pressable
                accessibilityRole={multiple ? "checkbox" : "radio"}
                accessibilityState={{ checked: selected, disabled }}
                disabled={disabled}
                aria-checked={selected}
                accessibilityLabel={item.label}
                onPress={() => onPress(item)}
                style={({ pressed }) => [
                  styles.option,
                  { borderBottomColor: colors.borderSubtle },
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  weight={selected ? "700" : "500"}
                  color={disabled ? "textSecondary" : "textPrimary"}
                  style={styles.label}
                >
                  {item.label}
                </Text>
                {selected && <Icon name="check" size={22} color={colors.textLink} strokeWidth={2.25} />}
              </Pressable>
            </>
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
  shortList: { flexGrow: 0 },
  option: {
    minHeight: size.touchTarget + 4,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
  },
  group: { marginTop: spacing.md },
  label: { flex: 1 },
  empty: { paddingVertical: spacing.xl, textAlign: "center" },
  pressed: { opacity: 0.6 },
});
