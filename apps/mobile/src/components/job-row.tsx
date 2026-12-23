import type { JobCard as Job } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { categoryLook } from "@/jobs/categories";
import { describeJob, formatDate, formatDistance, formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import { Pay } from "./pay";
import { SaveButton } from "./save-button";
import { Tag } from "./tag";
import { Text } from "./text";

type JobRowProps = {
  job: Job;
  onPress: () => void;
  /** No longer listed, so it cannot be opened */
  closed?: boolean;
};

/** One line of a downward list */
export function JobRow({ job, onPress, closed = false }: JobRowProps) {
  const strings = useStrings();
  const districtName = useDistrictName();
  const { colors, category } = useTheme();
  const tint = category(categoryLook(job.category));
  const date = job.workStart ? formatDate(job.workStart, strings) : null;

  const distance = formatDistance(job, strings);

  return (
    <View style={[styles.row, { borderBottomColor: colors.borderSubtle }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${closed ? `${strings.job.closed}. ` : ""}${describeJob(job, strings, districtName)}`}
        accessibilityState={{ disabled: closed }}
        disabled={closed}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={[styles.tile, { backgroundColor: tint.background }]}>
          {date ? (
            <>
              <Text variant="title" style={{ color: tint.foreground }} maxFontSizeMultiplier={1.2}>
                {date.day}
              </Text>
              <Text variant="caption" style={{ color: tint.foreground }} maxFontSizeMultiplier={1.2}>
                {date.monthShort}
              </Text>
            </>
          ) : (
            <Icon category={categoryLook(job.category)} size={26} color={tint.foreground} />
          )}
        </View>
        <View style={styles.details}>
          {closed && <Tag label={strings.job.closed} />}
          <Text variant="bodyStrong">{job.title}</Text>
          <Text variant="small" color="textSecondary">{`${job.company.name} · ${formatPlace(job, districtName)}`}</Text>
          <View style={styles.payLine}>
            <Pay job={job} variant="label" />
            {distance && (
              <Text variant="small" weight="600" color="textPlace">
                {`· ${distance}`}
              </Text>
            )}
          </View>
        </View>
      </Pressable>
      <View style={styles.save}>
        <SaveButton job={job} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", paddingVertical: spacing.md, borderBottomWidth: 1 },
  main: { flex: 1, flexDirection: "row", gap: 14 },
  pressed: { opacity: 0.6 },
  tile: { width: 48, height: 54, borderRadius: radius.control, alignItems: "center", justifyContent: "center" },
  details: { flex: 1, minWidth: 0, gap: 3 },
  // The heart's touch area reaches past the margin, so the heart itself lines up with the page edge
  save: { marginRight: -11 },
  payLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: spacing.xxs, marginTop: spacing.xxs },
});
