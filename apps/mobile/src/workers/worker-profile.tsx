import type { WorkerDetail } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { useState } from "react";
import { Image, Linking, Pressable, StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { FormSection } from "@/components/form-section";
import { PhotoViewer } from "@/components/photo-viewer";
import { SidewaysList } from "@/components/sideways-list";
import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";
import { socialNames } from "@/me/social-links";
import { useTheme } from "@/theme/theme";

import { formatDays, formatExpectedPay, formatStart } from "./format-worker";
import { useProfessionName, useSkillName } from "./professions";

type Profile = NonNullable<WorkerDetail["profile"]>;

/** Everything the person wrote about themselves as a worker */
export function WorkerProfile({ profile }: { profile: Profile }) {
  const { profile: texts } = useStrings().workers;
  const professionName = useProfessionName();
  const skillName = useSkillName();
  const { bio, primaryProfession, additionalProfessions, skills, workHistory, certificates, portfolio } = profile;
  return (
    <>
      {bio && (
        <FormSection title={texts.about}>
          <Text>{bio}</Text>
        </FormSection>
      )}
      <Wishes profile={profile} />
      {additionalProfessions.length > 0 && (
        <FormSection title={texts.professions}>
          <Tags labels={[primaryProfession, ...additionalProfessions].map(professionName)} />
        </FormSection>
      )}
      {skills.length > 0 && (
        <FormSection title={texts.skills}>
          <Tags labels={skills.map(skillName)} />
        </FormSection>
      )}
      {portfolio.length > 0 && (
        <FormSection title={texts.portfolio}>
          <Portfolio photos={portfolio} />
        </FormSection>
      )}
      {workHistory && (
        <FormSection title={texts.workHistory}>
          <Text>{workHistory}</Text>
        </FormSection>
      )}
      {certificates && (
        <FormSection title={texts.certificates}>
          <Text>{certificates}</Text>
        </FormSection>
      )}
    </>
  );
}

function Wishes({ profile }: { profile: Profile }) {
  const strings = useStrings();
  const { profile: texts } = strings.workers;
  const districtName = useDistrictName();
  const { preferredDistricts, maxCommuteKm, willingToRelocate, workTypes, workplace, availableFrom, availableDays } = profile;
  const facts = [
    [texts.pay, formatExpectedPay(profile.expectedPay, strings)],
    [texts.start, formatStart(availableFrom, strings)],
    [texts.days, formatDays(availableDays, strings.format.weekdays)],
    [texts.types, workTypes.map((type) => strings.employmentType[type]).join(", ")],
    [strings.workProfile.workplace, strings.workProfile.workplaces[workplace]],
    [texts.home, formatPlace(profile, districtName)],
    [texts.preferredDistricts, preferredDistricts.map(districtName).join(", ")],
    [texts.age, profile.ageRange],
  ] as const;
  const notes = [
    maxCommuteKm ? fill(texts.commute, { km: maxCommuteKm }) : null,
    willingToRelocate ? texts.relocate : null,
  ].filter((note) => note !== null);
  return (
    <FormSection title={texts.wishes}>
      <View style={styles.facts}>
        {facts.map(
          ([label, value]) =>
            value && (
              <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={styles.fact}>
                <Text variant="small" color="textSecondary">
                  {label}
                </Text>
                <Text weight="600">{value}</Text>
              </View>
            ),
        )}
        {notes.map((note) => (
          <Text key={note}>{note}</Text>
        ))}
      </View>
    </FormSection>
  );
}

const Tags = ({ labels }: { labels: string[] }) => (
  <View style={styles.tags}>
    {labels.map((label) => (
      <Tag key={label} label={label} />
    ))}
  </View>
);

function Portfolio({ photos }: { photos: Profile["portfolio"] }) {
  const { profile: texts } = useStrings().workers;
  const { colors } = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  const labelOf = (number: number) => fill(texts.photo, { number });
  return (
    <>
      <View style={styles.photos}>
        <SidewaysList>
          {photos.map(({ id, url }, index) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={labelOf(index + 1)}
              onPress={() => setOpen(index)}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Image source={{ uri: url }} style={[styles.photo, { backgroundColor: colors.surfaceMuted }]} />
            </Pressable>
          ))}
        </SidewaysList>
      </View>
      {open !== null && <PhotoViewer photos={photos} start={open} labelOf={labelOf} onClose={() => setOpen(null)} />}
    </>
  );
}

export function WorkerLinks({ links }: { links: WorkerDetail["socialLinks"] }) {
  const { workers, companies } = useStrings();
  if (links.length === 0) return null;
  return (
    <FormSection title={workers.profile.links}>
      <Text variant="small" color="textSecondary">
        {workers.profile.linksHint}
      </Text>
      {links.map(({ kind, url, label }) => (
        <View key={kind} style={styles.start}>
          <Button
            variant="link"
            label={fill(companies.openLink, { kind: socialNames[kind], label })}
            onPress={() => Linking.openURL(url)}
          />
        </View>
      ))}
    </FormSection>
  );
}

const styles = StyleSheet.create({
  facts: { gap: spacing.sm, marginTop: spacing.sm },
  fact: { gap: 2 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.sm },
  photos: { marginTop: spacing.sm },
  photo: { width: 148, height: 148, borderRadius: radius.tile },
  start: { alignItems: "flex-start" },
  pressed: { opacity: 0.7 },
});
