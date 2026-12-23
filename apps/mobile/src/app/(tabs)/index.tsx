import { radius, size, spacing, type CategoryName } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { CategoryTile } from "@/components/category-tile";
import { Chip } from "@/components/chip";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icon";
import { IconButton } from "@/components/icon-button";
import { Input } from "@/components/input";
import { JobCard } from "@/components/job-card";
import { JobRow } from "@/components/job-row";
import { Logo } from "@/components/logo";
import { MapPreview } from "@/components/map-preview";
import { Screen } from "@/components/screen";
import { SectionHeader } from "@/components/section-header";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { filterJobs, hasFilters, noFilters, type JobFilters } from "@/jobs/filter-jobs";
import { sampleJobs, sampleLocation } from "@/jobs/sample-jobs";
import type { EmploymentType, Job } from "@/jobs/types";
import { useTheme } from "@/theme/theme";

const shownCategories: CategoryName[] = [
  "sales",
  "service",
  "agriculture",
  "construction",
  "education",
  "health",
  "transport",
  "other",
];
const employmentTypes: EmploymentType[] = ["ONE_DAY", "PART_TIME", "FULL_TIME"];

const oneDayJobs = sampleJobs.filter((job) => job.employmentType === "ONE_DAY");
const otherJobs = sampleJobs.filter((job) => job.employmentType !== "ONE_DAY");
const nearbyJobs = otherJobs.filter((job) => job.distanceKm !== undefined);

export default function DiscoverScreen() {
  const strings = useStrings();
  const router = useRouter();
  const [filters, setFilters] = useState(noFilters);
  const change = (changed: Partial<JobFilters>) => setFilters((current) => ({ ...current, ...changed }));
  const openJob = (job: Job) => router.push({ pathname: "/job/[id]", params: { id: job.id } });

  return (
    <Screen>
      <TopBar />
      <Text variant="display" accessibilityRole="header" style={styles.title}>
        {strings.discover.title}
      </Text>
      <Input
        icon="search"
        label={strings.discover.searchLabel}
        placeholder={strings.discover.searchPlaceholder}
        clearLabel={strings.discover.clearSearch}
        value={filters.query}
        onChangeText={(query) => change({ query })}
        returnKeyType="search"
        autoCorrect={false}
      />
      <SidewaysList>
        {shownCategories.map((category) => {
          const selected = filters.category === category;
          return (
            <CategoryTile
              key={category}
              category={category}
              selected={selected}
              onPress={() => change({ category: selected ? null : category })}
            />
          );
        })}
      </SidewaysList>
      {hasFilters(filters) ? (
        <Results filters={filters} onChange={change} onClear={() => setFilters(noFilters)} onOpenJob={openJob} />
      ) : (
        <Overview
          onSeeOneDayJobs={() => change({ employmentType: "ONE_DAY" })}
          onOpenMap={() => router.navigate("/map")}
          onOpenJob={openJob}
        />
      )}
    </Screen>
  );
}

function TopBar() {
  const strings = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View style={styles.topBar}>
      <Logo />
      <View style={styles.topBarEnd}>
        <View style={[styles.location, { backgroundColor: colors.surfaceMuted }]}>
          <Icon name="pin" size={17} color={colors.textLink} strokeWidth={2} />
          <Text variant="small" weight="700" numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {sampleLocation}
          </Text>
        </View>
        <IconButton
          icon="bell"
          label={strings.applications.title}
          color={colors.textPrimary}
          onPress={() => router.navigate("/applications")}
        />
      </View>
    </View>
  );
}

type OverviewProps = {
  onSeeOneDayJobs: () => void;
  onOpenMap: () => void;
  onOpenJob: (job: Job) => void;
};

function Overview({ onSeeOneDayJobs, onOpenMap, onOpenJob }: OverviewProps) {
  const { discover } = useStrings();
  return (
    <>
      <SectionHeader
        title={discover.oneDayThisWeek}
        action={{ label: discover.seeAll, onPress: onSeeOneDayJobs }}
      />
      <SidewaysList>
        {oneDayJobs.map((job) => (
          <JobCard key={job.id} job={job} onPress={() => onOpenJob(job)} />
        ))}
      </SidewaysList>
      <SectionHeader title={discover.nearby} action={{ label: discover.openMap, onPress: onOpenMap }} />
      <MapPreview jobs={nearbyJobs} onPress={onOpenMap} />
      <SectionHeader title={discover.newJobs} />
      {otherJobs.map((job) => (
        <JobRow key={job.id} job={job} onPress={() => onOpenJob(job)} />
      ))}
    </>
  );
}

type ResultsProps = {
  filters: JobFilters;
  onChange: (changed: Partial<JobFilters>) => void;
  onClear: () => void;
  onOpenJob: (job: Job) => void;
};

function Results({ filters, onChange, onClear, onOpenJob }: ResultsProps) {
  const strings = useStrings();
  const jobs = filterJobs(sampleJobs, filters);
  return (
    <>
      <SidewaysList>
        <Chip
          label={strings.allTypes}
          selected={filters.employmentType === null}
          onPress={() => onChange({ employmentType: null })}
        />
        {employmentTypes.map((employmentType) => (
          <Chip
            key={employmentType}
            label={strings.employmentType[employmentType]}
            selected={filters.employmentType === employmentType}
            onPress={() => onChange({ employmentType })}
          />
        ))}
      </SidewaysList>
      {jobs.length === 0 ? (
        <EmptyState
          icon="search"
          title={strings.discover.noResults}
          text={strings.discover.noResultsHint}
          action={{ label: strings.discover.clearAll, onPress: onClear }}
        />
      ) : (
        <>
          <SectionHeader
            title={fill(strings.discover.results, { count: jobs.length })}
            action={{ label: strings.discover.clearAll, onPress: onClear }}
          />
          {jobs.map((job) => (
            <JobRow key={job.id} job={job} onPress={() => onOpenJob(job)} />
          ))}
        </>
      )}
    </>
  );
}

/** Scrolls to the edges of the screen, past the page margins */
function SidewaysList({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.sideways}
      contentContainerStyle={styles.sidewaysContent}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  topBarEnd: { flexDirection: "row", alignItems: "center", flexShrink: 1, gap: spacing.xxs, marginRight: -11 },
  location: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    gap: 6,
    minHeight: size.touchTarget,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
  },
  title: { marginTop: spacing.xl, marginBottom: spacing.md },
  sideways: { flexGrow: 0, marginHorizontal: -spacing.lg, marginTop: spacing.sm },
  sidewaysContent: { gap: 10, paddingHorizontal: spacing.lg },
});
