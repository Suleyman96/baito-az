import { FORM_FIELD } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { canApply, canWithdraw } from "@/applications/status";
import { StatusTag } from "@/applications/status-tag";
import { WithdrawButton } from "@/applications/withdraw-button";
import { useRequireLogin } from "@/auth/require-login";
import { useIsEmployer } from "@/auth/seeker-only";
import { useSideTexts } from "@/auth/side-texts";
import { CompanyLogo } from "@/companies/company-logo";
import { Button } from "@/components/button";
import { ContactButton } from "@/components/contact-button";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icon";
import { IconButton } from "@/components/icon-button";
import { JobPlace } from "@/components/job-place";
import { Pay } from "@/components/pay";
import { LoadProblem } from "@/components/problem";
import { SaveButton } from "@/components/save-button";
import { Screen, useGoBack } from "@/components/screen";
import { ShareButton } from "@/components/share-button";
import { SidewaysList } from "@/components/sideways-list";
import { Text } from "@/components/text";
import { ApiError } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import type { Job } from "@/api/responses";
import { fill, useStrings, type Strings } from "@/i18n";
import { categoryLook } from "@/jobs/categories";
import { formatDate, formatHours, formatPlace, type DistrictName } from "@/jobs/format-job";
import { useDistrictName, useJob } from "@/jobs/queries";
import { ReportButton } from "@/reports/report-button";
import { useTheme } from "@/theme/theme";

export default function JobScreen() {
  const { id } = useLocalSearchParams<"/job/[id]">();
  const strings = useStrings();
  const router = useRouter();
  const { browse } = useSideTexts();
  const online = useIsOnline();
  const { data: job, error, isLoading, refetch } = useJob(id);

  if (job) return <JobDetails job={job} />;
  if (error instanceof ApiError && error.code === "NOT_FOUND") {
    const started = error.fields[FORM_FIELD] === "jobStarted";
    return (
      <Screen back>
        <EmptyState
          icon="search"
          title={started ? strings.fieldErrors.jobStarted : strings.job.notFound}
          text={started ? undefined : strings.job.notFoundHint}
          action={{ label: browse, onPress: () => router.replace("/") }}
        />
      </Screen>
    );
  }
  return (
    <Screen back>
      <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
    </Screen>
  );
}

function JobDetails({ job }: { job: Job }) {
  const isEmployer = useIsEmployer();
  const insets = useSafeAreaInsets();
  const strings = useStrings();
  const router = useRouter();
  const { colors, category } = useTheme();
  const tint = category(categoryLook(job.category));
  const districtName = useDistrictName();
  const facts = listFacts(job, strings, districtName);
  const requirements = job.requirements?.split("\n").filter((line) => line.trim()) ?? [];

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Cover job={job} />
      <ScrollView contentContainerStyle={[styles.content, isEmployer && { paddingBottom: insets.bottom + spacing.xxl }]}>
        <Text variant="label" style={{ color: tint.foreground }}>
          {`${strings.employmentType[job.employmentType]} · ${strings.category[categoryLook(job.category)]}`}
        </Text>
        <Text variant="heading" accessibilityRole="header" style={styles.title}>
          {job.title}
        </Text>
        <Pay job={job} variant="display" />
        <View style={[styles.facts, { backgroundColor: colors.surfaceSubtle }]}>
          {facts.map((fact) => (
            <View key={fact.label} style={facts.length > 1 ? styles.fact : styles.onlyFact} accessible>
              <Text variant="small" color="textSecondary">
                {fact.label}
              </Text>
              <Text weight="600">{fact.value}</Text>
            </View>
          ))}
        </View>
        <JobPlace job={job} />
        <Section title={strings.job.about}>
          <Text>{job.description}</Text>
        </Section>
        {requirements.length > 0 && (
          <Section title={strings.job.requirements}>
            {requirements.map((requirement, index) => (
              <View key={index} style={styles.line}>
                <Icon name="check" size={20} color={colors.textLink} strokeWidth={2.25} />
                <Text style={styles.lineText}>{requirement}</Text>
              </View>
            ))}
          </Section>
        )}
        {job.images.length > 0 && (
          <Section title={strings.job.photos}>
            <SidewaysList>
              {job.images.map(({ id, url }, index) => (
                <Image
                  key={id}
                  source={{ uri: url }}
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={fill(strings.job.photo, { number: index + 1 })}
                  style={[styles.photo, { backgroundColor: colors.surfaceMuted }]}
                />
              ))}
            </SidewaysList>
          </Section>
        )}
        <Section title={strings.job.employer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={fill(strings.companies.openPage, { name: job.company.name })}
            onPress={() => router.push({ pathname: "/company/[id]", params: { id: job.company.id } })}
            style={({ pressed }) => [styles.employer, pressed && styles.pressed]}
          >
            <CompanyLogo name={job.company.name} logo={job.company.logo} size={48} />
            <View style={styles.lineText}>
              <Text weight="600">{job.company.name}</Text>
              {job.company.isPrivatePerson && (
                <Text variant="small" color="textSecondary">
                  {strings.job.privatePerson}
                </Text>
              )}
            </View>
            <Icon name="chevron" size={20} color={colors.textPlaceholder} />
          </Pressable>
          <ContactButton contact={job.contact} />
        </Section>
        {isEmployer && (
          <Text variant="small" color="textSecondary" style={styles.note}>
            {strings.company.applyNote}
          </Text>
        )}
        <View style={styles.report}>
          <ReportButton targetType="JOB" targetId={job.id} subject={job.title} />
        </View>
      </ScrollView>
      {!isEmployer && <Footer job={job} />}
    </View>
  );
}

/** Applying, or what became of the application */
function Footer({ job }: { job: Job }) {
  const strings = useStrings();
  const router = useRouter();
  const requireLogin = useRequireLogin();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { myApplication } = job;

  return (
    <View
      style={[
        styles.footer,
        { borderTopColor: colors.borderSubtle, paddingBottom: Math.max(insets.bottom, spacing.md) },
      ]}
    >
      {myApplication && (
        <View style={styles.applied}>
          <Text variant="small" maxFontSizeMultiplier={1.4}>
            {fill(strings.job.applied, { date: formatDate(myApplication.createdAt, strings).short })}
          </Text>
          <StatusTag status={myApplication.status} />
        </View>
      )}
      {canApply(myApplication) ? (
        <Button
          label={strings.job.apply}
          onPress={() => requireLogin(() => router.push({ pathname: "/job/[id]/apply", params: { id: job.id } }))}
        />
      ) : (
        <Button variant="quiet" label={strings.applications.title} onPress={() => router.navigate("/applications")} />
      )}
      {myApplication && canWithdraw(myApplication.status) && (
        <View style={styles.withdraw}>
          <WithdrawButton applicationId={myApplication.id} job={job} />
        </View>
      )}
    </View>
  );
}

function Cover({ job }: { job: Job }) {
  const strings = useStrings();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const tint = useTheme().category(categoryLook(job.category));

  return (
    <View style={[styles.cover, { height: 124 + insets.top, backgroundColor: tint.background }]}>
      <View style={[styles.art, { top: insets.top + spacing.xs }]}>
        <Icon category={categoryLook(job.category)} size={150} color={tint.foreground} strokeWidth={1.1} />
      </View>
      <View style={[styles.coverButtons, { top: insets.top + spacing.xs }]}>
        <IconButton icon="back" label={strings.back} raised onPress={goBack} />
        <View style={styles.coverEnd}>
          <ShareButton job={job} raised />
          <SaveButton job={job} raised />
        </View>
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

function listFacts(job: Job, strings: Strings, districtName: DistrictName): { label: string; value: string }[] {
  const facts = [];
  const hours = formatHours(job);
  if (job.workStart) facts.push({ label: strings.job.date, value: formatDate(job.workStart, strings).long });
  if (hours) facts.push({ label: strings.job.hours, value: hours });
  if (job.workersNeeded) {
    facts.push({ label: strings.job.workersNeeded, value: fill(strings.job.people, { count: job.workersNeeded }) });
  }
  facts.push({ label: strings.job.place, value: formatPlace(job, districtName) });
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
  coverEnd: { flexDirection: "row", gap: spacing.xs },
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
  onlyFact: { width: "100%", gap: 2 },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xxs },
  lineText: { flex: 1 },
  section: { marginTop: spacing.xl, gap: spacing.xs },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, borderTopWidth: 1, gap: spacing.xs },
  applied: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: spacing.xs },
  withdraw: { alignItems: "center", marginVertical: -spacing.xs },
  note: { marginTop: spacing.xl },
  report: { alignItems: "flex-start", marginTop: spacing.lg },
  photo: { width: 220, height: 150, borderRadius: radius.tile },
  employer: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  pressed: { opacity: 0.6 },
});
