import { radius, spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icon";
import { IconButton } from "@/components/icon-button";
import { Pay } from "@/components/pay";
import { SaveButton } from "@/components/save-button";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings, type Strings } from "@/i18n";
import { formatDate, formatDistance } from "@/jobs/format-job";
import { sampleJobs } from "@/jobs/sample-jobs";
import type { Job } from "@/jobs/types";
import { useTheme } from "@/theme/theme";

export default function JobScreen() {
  const { id } = useLocalSearchParams<"/job/[id]">();
  const strings = useStrings();
  const router = useRouter();
  const job = sampleJobs.find((candidate) => candidate.id === id);

  if (!job) {
    return (
      <Screen>
        <EmptyState
          icon="search"
          title={strings.job.notFound}
          text={strings.job.notFoundHint}
          action={{ label: strings.browseJobs, onPress: () => router.replace("/") }}
        />
      </Screen>
    );
  }
  return <JobDetails job={job} />;
}

function JobDetails({ job }: { job: Job }) {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const { colors, category } = useTheme();
  const tint = category(job.category);
  const distance = formatDistance(job, strings);

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Cover job={job} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="label" style={{ color: tint.foreground }}>
          {`${strings.employmentType[job.employmentType]} · ${strings.category[job.category]}`}
        </Text>
        <Text variant="heading" accessibilityRole="header" style={styles.title}>
          {job.title}
        </Text>
        <Pay job={job} variant="display" />
        <View style={[styles.facts, { backgroundColor: colors.surfaceSubtle }]}>
          {listFacts(job, strings).map((fact) => (
            <View key={fact.label} style={styles.fact} accessible>
              <Text variant="small" color="textSecondary">
                {fact.label}
              </Text>
              <Text weight="600">{fact.value}</Text>
            </View>
          ))}
        </View>
        {distance && (
          <View style={styles.line}>
            <Icon name="pin" size={18} color={colors.textPlace} strokeWidth={2} />
            <Text variant="label" color="textPlace">
              {distance}
            </Text>
          </View>
        )}
        <Section title={strings.job.about}>
          <Text>{job.description}</Text>
        </Section>
        <Section title={strings.job.requirements}>
          {job.requirements.map((requirement) => (
            <View key={requirement} style={styles.line}>
              <Icon name="check" size={20} color={colors.textLink} strokeWidth={2.25} />
              <Text style={styles.lineText}>{requirement}</Text>
            </View>
          ))}
        </Section>
        <Section title={strings.job.employer}>
          <Text weight="600">{job.company}</Text>
        </Section>
      </ScrollView>
      <View
        style={[
          styles.footer,
          { borderTopColor: colors.borderSubtle, paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}
      >
        <Text variant="small" color="textSecondary" style={styles.footerNote}>
          {strings.job.applySoon}
        </Text>
        <Button label={strings.job.apply} disabled />
      </View>
    </View>
  );
}

function Cover({ job }: { job: Job }) {
  const strings = useStrings();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tint = useTheme().category(job.category);
  // A link can open this screen first, with nothing to go back to
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

  return (
    <View style={[styles.cover, { height: 124 + insets.top, backgroundColor: tint.background }]}>
      <View style={[styles.art, { top: insets.top + spacing.xs }]}>
        <Icon category={job.category} size={150} color={tint.foreground} strokeWidth={1.1} />
      </View>
      <View style={[styles.coverButtons, { top: insets.top + spacing.xs }]}>
        <IconButton icon="back" label={strings.back} raised onPress={goBack} />
        <SaveButton jobId={job.id} raised />
      </View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function listFacts(job: Job, strings: Strings): { label: string; value: string }[] {
  const facts = [];
  if (job.date) facts.push({ label: strings.job.date, value: formatDate(job.date, strings).long });
  if (job.schedule) facts.push({ label: strings.job.schedule, value: job.schedule });
  if (job.startTime && job.endTime) {
    facts.push({ label: strings.job.hours, value: `${job.startTime}–${job.endTime}` });
  }
  if (job.workersNeeded) {
    facts.push({ label: strings.job.workersNeeded, value: fill(strings.job.people, { count: job.workersNeeded }) });
  }
  facts.push({ label: strings.job.address, value: job.place });
  return facts;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  cover: { overflow: "hidden" },
  art: { position: "absolute", left: 0, right: 0, alignItems: "center", opacity: 0.9 },
  coverButtons: {
    position: "absolute",
    left: 14,
    right: 14,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  title: { marginTop: 6, marginBottom: spacing.sm },
  facts: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: spacing.lg,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.tile,
  },
  fact: { width: "50%", paddingRight: spacing.sm, gap: 2 },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xxs },
  lineText: { flex: 1 },
  section: { marginTop: spacing.xl, gap: spacing.xs },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, borderTopWidth: 1, gap: spacing.xs },
  footerNote: { textAlign: "center" },
});
