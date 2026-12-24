import { WEEKDAYS, type OwnWorkerProfile } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { useLanguage, useStrings } from "@/i18n";
import { formatMoney } from "@/jobs/format-job";
import { useConfig, useDistrictName } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

type WorkProfileCardProps = { profile: OwnWorkerProfile | null; onEdit: () => void };

/** The most important parts of the user's work profile, or why to make one */
export function WorkProfileCard({ profile, onEdit }: WorkProfileCardProps) {
  const strings = useStrings();
  const { profile: texts } = strings;
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { borderColor: colors.borderSubtle }]}>
      {profile ? <Summary profile={profile} /> : <Text color="textSecondary">{texts.workEmpty}</Text>}
      <Button
        variant={profile ? "quiet" : "strong"}
        label={profile ? texts.workEdit : texts.workCreate}
        onPress={onEdit}
      />
    </View>
  );
}

function Summary({ profile }: { profile: OwnWorkerProfile }) {
  const strings = useStrings();
  const { profile: texts, workProfile, format } = strings;
  const language = useLanguage();
  const config = useConfig().data;
  const districtName = useDistrictName();
  const { primaryProfession, skills, availableDays, expectedPay, place, visible } = profile;

  const names = new Map(
    [...(config?.professionGroups ?? []), ...(config?.skillGroups ?? [])].flatMap(({ items }) =>
      items.map(({ slug, name }) => [slug, name[language]] as const),
    ),
  );
  const nameOf = (slug: string) => names.get(slug) ?? slug;
  const days = WEEKDAYS.flatMap((day, index) =>
    availableDays.includes(day) ? [format.weekdaysShort[(index + 1) % 7]] : [],
  );
  const pay =
    expectedPay.amount === null
      ? format.payByAgreement
      : `${formatMoney(expectedPay.amount, strings)} / ${strings.payPeriod[expectedPay.period]}`;

  return (
    <>
      <Tag
        label={visible ? texts.shown : texts.hidden}
        background={visible ? "statusAcceptedBackground" : undefined}
        text={visible ? "statusAcceptedText" : undefined}
      />
      <Text variant="bodyStrong">{nameOf(primaryProfession)}</Text>
      <Text variant="small" color="textSecondary">
        {[place.name ?? districtName(place.district), pay].join(" · ")}
      </Text>
      {skills.length > 0 && <Text variant="small">{`${workProfile.skills}: ${skills.map(nameOf).join(", ")}`}</Text>}
      {days.length > 0 && <Text variant="small">{`${workProfile.days}: ${days.join(", ")}`}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.tile, borderWidth: 1 },
});
