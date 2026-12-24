import { radius, size, spacing } from "@baito/tokens";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { fill, useStrings } from "@/i18n";
import { listWeeks, moveMonth, type Day } from "@/jobs/calendar";
import { formatDate } from "@/jobs/format-job";
import { useTheme } from "@/theme/theme";

import { IconButton } from "./icon-button";
import { Text } from "./text";

type CalendarProps = { value: Day | null; first: Day; last: Day; onPick: (day: Day) => void };

/** One month to choose a day from. Days outside first to last cannot be chosen */
export function Calendar({ value, first, last, onPick }: CalendarProps) {
  const strings = useStrings();
  const { form, format } = strings;
  const { colors } = useTheme();
  const [month, setMonth] = useState(moveMonth(value ?? first, 0));
  const [year, monthNumber] = month.split("-").map(Number);
  const title = fill(format.monthYear, { month: format.monthTitles[(monthNumber ?? 1) - 1] ?? "", year: year ?? "" });
  const { weekdaysShort } = format;

  return (
    <View style={styles.calendar}>
      <View style={styles.header}>
        <IconButton
          icon="back"
          label={form.previousMonth}
          disabled={month <= first}
          color={month <= first ? colors.surfaceMuted : colors.textPrimary}
          onPress={() => setMonth(moveMonth(month, -1))}
        />
        <Text variant="bodyStrong" accessibilityLiveRegion="polite">
          {title}
        </Text>
        <IconButton
          icon="chevron"
          label={form.nextMonth}
          disabled={moveMonth(month, 1) > last}
          color={moveMonth(month, 1) > last ? colors.surfaceMuted : colors.textPrimary}
          onPress={() => setMonth(moveMonth(month, 1))}
        />
      </View>
      {/* Every day says its weekday itself */}
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        {[...weekdaysShort.slice(1), ...weekdaysShort.slice(0, 1)].map((name) => (
          <Text key={name} variant="small" color="textSecondary" maxFontSizeMultiplier={1.3} style={styles.weekday}>
            {name}
          </Text>
        ))}
      </View>
      {listWeeks(month).map((week, index) => (
        <View key={index} style={styles.week}>
          {week.map((day, position) => {
            if (!day) return <View key={position} style={styles.day} />;
            const selected = day === value;
            const disabled = day < first || day > last;
            return (
              <Pressable
                key={position}
                accessibilityRole="button"
                accessibilityLabel={formatDate(day, strings).long}
                accessibilityState={{ selected, disabled }}
                aria-pressed={selected}
                disabled={disabled}
                onPress={() => onPick(day)}
                style={({ pressed }) => [
                  styles.day,
                  selected && { backgroundColor: colors.actionPrimary },
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  weight={selected ? "700" : "500"}
                  color={selected ? "onActionPrimary" : disabled ? "textPlaceholder" : "textPrimary"}
                  maxFontSizeMultiplier={1.4}
                  style={disabled && styles.disabled}
                >
                  {Number(day.slice(-2))}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { paddingHorizontal: spacing.lg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  week: { flexDirection: "row" },
  weekday: { flex: 1, textAlign: "center" },
  day: {
    flex: 1,
    minHeight: size.touchTarget,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { textDecorationLine: "line-through" },
  pressed: { opacity: 0.6 },
});
