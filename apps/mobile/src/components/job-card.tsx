import type { JobCard as Job } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { categoryLook } from "@/jobs/categories";
import { describeJob, formatDate, formatDistance, formatDuration, formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { Pay } from "./pay";
import { SaveButton } from "./save-button";
import { Text } from "./text";

type JobCardProps = {
  job: Job;
  onPress: () => void;
};

/** The tall card of a sideways list */
export function JobCard({ job, onPress }: JobCardProps) {
  const strings = useStrings();
  const districtName = useDistrictName();
  const { colors, category } = useTheme();
  const tint = category(categoryLook(job.category));
  const duration = formatDuration(job, strings);

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={describeJob(job, strings, districtName)}
        onPress={onPress}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.cover, { backgroundColor: tint.background }]}>
          <View style={styles.art}>
            <Icon category={categoryLook(job.category)} size={104} color={tint.foreground} strokeWidth={1.25} />
          </View>
          {job.workStart && (
            <View style={[styles.date, { backgroundColor: colors.surface }]}>
              <Text variant="small" weight="700" color="textAccent" maxFontSizeMultiplier={1.4}>
                {formatDate(job.workStart, strings).short}
              </Text>
            </View>
          )}
        </View>
        <View style={styles.body}>
          <Text variant="bodyStrong">{job.title}</Text>
          <Text variant="small" color="textSecondary">
            {duration ? `${job.company.name} · ${duration}` : job.company.name}
          </Text>
          <View style={styles.footer}>
            <Pay job={job} variant="title" />
            <View style={styles.place}>
              <Icon name="pin" size={15} color={colors.textPlace} strokeWidth={2} />
              <Text variant="small" weight="600" color="textPlace" style={styles.placeText}>
                {formatDistance(job, strings) ?? formatPlace(job, districtName)}
              </Text>
            </View>
          </View>
        </View>
      </Pressable>
      <View style={styles.save}>
        <SaveButton job={job} raised />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: 262 },
  card: { flexGrow: 1, borderRadius: radius.card, borderWidth: 1, overflow: "hidden" },
  pressed: { opacity: 0.8 },
  cover: { height: 96, overflow: "hidden" },
  art: { position: "absolute", right: 60, bottom: -14, opacity: 0.9 },
  date: {
    position: "absolute",
    left: spacing.sm,
    bottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.small,
  },
  body: { flexGrow: 1, gap: 3, padding: 14 },
  footer: {
    marginTop: "auto",
    paddingTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  place: { flexDirection: "row", alignItems: "center", gap: spacing.xxs, flexShrink: 1 },
  placeText: { flexShrink: 1 },
  save: { position: "absolute", top: spacing.xs, right: spacing.xs },
});
