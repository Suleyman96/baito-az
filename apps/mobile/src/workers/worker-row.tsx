import type { WorkerCard } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";
import { Avatar } from "@/me/avatar";
import { useTheme } from "@/theme/theme";

import { formatAverage, formatDays, formatExpectedPay, formatRecord, formatStart } from "./format-worker";
import { useProfessionName } from "./professions";

/** Someone who looks for work, as one line of a list */
export function WorkerRow({ worker, onPress }: { worker: WorkerCard; onPress: () => void }) {
  const strings = useStrings();
  const districtName = useDistrictName();
  const professionName = useProfessionName();
  const { colors } = useTheme();
  const { name, avatar, rating, primaryProfession, availableFrom, availableDays, workTypes } = worker;

  const profession = professionName(primaryProfession);
  const average = formatAverage(rating, strings);
  const place = formatPlace(worker, districtName);
  const record = formatRecord(worker, strings);
  const start = formatStart(availableFrom, strings);
  const pay = formatExpectedPay(worker.expectedPay, strings);
  const types = workTypes.map((type) => strings.employmentType[type]).join(", ");
  const when = (names: readonly string[]) => [start, formatDays(availableDays, names)].filter(Boolean).join(" · ");
  const spoken = [
    name,
    profession,
    average && `${average} / 5, ${fill(strings.reviews.count, { count: rating.count })}`,
    place,
    record,
    when(strings.format.weekdays),
    pay,
    types,
  ];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken.filter(Boolean).join(", ")}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.borderSubtle }, pressed && styles.pressed]}
    >
      <Avatar name={name} image={avatar} size={52} />
      <View style={styles.details}>
        <Text variant="bodyStrong">{name}</Text>
        <Text variant="small" weight="700">
          {average ? `${profession} · ★ ${average} (${rating.count})` : profession}
        </Text>
        <Text variant="small" weight="600" color="textPlace">
          {place}
        </Text>
        {record !== "" && (
          <Text variant="small" color="textSecondary">
            {record}
          </Text>
        )}
        <Text variant="small" color="textSecondary">
          {when(strings.format.weekdaysShort)}
        </Text>
        <Text variant="small" color="textSecondary">
          <Text variant="label" weight="800">
            {pay}
          </Text>
          {types && ` · ${types}`}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 14, paddingVertical: spacing.md, borderBottomWidth: 1 },
  details: { flex: 1, minWidth: 0, gap: 3 },
  pressed: { opacity: 0.6 },
});
