import type { BodyOf } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { Pay } from "@/components/pay";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { formatDate, formatHours, formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

import { toWorkStart, type JobFormValues } from "./form-values";

/** An amount that is still wrong is left out */
const toAmount = (value: number | null | undefined) => value || null;

/** The job in short, with the pay and the place in the words that job seekers see */
export function JobPreview({ values, body }: { values: JobFormValues; body: BodyOf<"updateJob"> }) {
  const strings = useStrings();
  const districtName = useDistrictName();
  const { colors } = useTheme();
  const { employmentType, district, place, title } = values;
  if (title.trim() === "") return null;

  const workStart = employmentType === "ONE_DAY" ? toWorkStart(values.workDate, values.startTime) : null;
  const durationHours = body.durationHours || null;
  return (
    <View style={[styles.preview, { backgroundColor: colors.surfaceSubtle }]}>
      <Text variant="small" color="textSecondary">
        {strings.ownJobs.form.preview}
      </Text>
      <Text variant="bodyStrong">{title.trim()}</Text>
      <Text variant="small" color="textSecondary">
        {[
          strings.employmentType[employmentType],
          district && formatPlace({ place: { district, locationId: place?.id ?? null, name: place?.name || null } }, districtName),
        ]
          .filter(Boolean)
          .join(" · ")}
      </Text>
      {workStart && <Text variant="small">{`${formatDate(workStart, strings).long}, ${formatHours({ workStart, durationHours })}`}</Text>}
      <Pay job={{ employmentType, pay: { min: toAmount(body.payMin), max: toAmount(body.payMax), period: body.payPeriod } }} variant="label" />
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { gap: 2, marginTop: spacing.xl, padding: spacing.md, borderRadius: radius.tile },
});
