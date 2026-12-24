import type { JobPin } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { categoryLook } from "@/jobs/categories";
import { formatDistance, formatDuration, formatPay, formatPlace, formatWalk } from "@/jobs/format-job";
import { useDistrictName, useJob } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import { Pay } from "./pay";
import { Text } from "./text";

type MapJobCardProps = { pin: JobPin; onPress: () => void; onClose: () => void };

/** The chosen pin's job. What the pin does not know, such as the employer, follows a moment later */
export function MapJobCard({ pin, onPress, onClose }: MapJobCardProps) {
  const strings = useStrings();
  const districtName = useDistrictName();
  const { colors, category } = useTheme();
  const { data: job } = useJob(pin.id);
  const tint = category(categoryLook(pin.category));
  const kind = [strings.employmentType[pin.employmentType], job && formatDuration(job, strings)];
  const way = job && [formatDistance(job, strings) ?? formatPlace(job, districtName), formatWalk(job, strings)];
  const join = (parts: (string | null | undefined)[], separator = " · ") => parts.filter(Boolean).join(separator);
  const approximate = pin.position.approximate ? strings.map.approximate : null;
  // The texts below hold empty lines while the rest is loading
  const label = join([...kind, pin.title, job?.company.name, ...(way ?? []), approximate, formatPay(pin, strings)], ", ");

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} accessibilityLiveRegion="polite">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={[styles.tile, { backgroundColor: tint.background }]}>
          <Icon category={categoryLook(pin.category)} size={30} color={tint.foreground} />
        </View>
        <View style={styles.details}>
          <Text variant="small" weight="700" style={{ color: tint.foreground }}>
            {join(kind)}
          </Text>
          <Text variant="bodyStrong" numberOfLines={2}>
            {pin.title}
          </Text>
          <Text variant="small" color="textSecondary" numberOfLines={1}>
            {job?.company.name ?? " "}
          </Text>
          <Text variant="small" weight="600" color="textPlace" numberOfLines={2}>
            {way ? join(way) : " "}
          </Text>
          {approximate && (
            <Text variant="small" color="textSecondary">
              {approximate}
            </Text>
          )}
          <Pay job={pin} variant="title" />
        </View>
      </Pressable>
      <IconButton icon="close" label={strings.filters.close} onPress={onClose} />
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
  tile: { width: 64, borderRadius: radius.control, alignItems: "center", justifyContent: "center" },
  details: { flex: 1, minWidth: 0, gap: 2 },
});
