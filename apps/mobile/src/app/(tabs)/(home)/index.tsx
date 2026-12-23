import type { JobCard as Job } from "@baito/contracts";
import { radius, size, spacing } from "@baito/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";

import { useIsOnline } from "@/api/query-client";
import { AreaSheet } from "@/components/area-sheet";
import { CategoryTile } from "@/components/category-tile";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icon";
import { IconButton } from "@/components/icon-button";
import { JobCard } from "@/components/job-card";
import { JobRow } from "@/components/job-row";
import { Logo } from "@/components/logo";
import { JobCardPlaceholders, JobRowPlaceholders } from "@/components/placeholders";
import { NearbySection } from "@/components/nearby-section";
import { LoadProblem, OfflineNotice } from "@/components/problem";
import { Screen } from "@/components/screen";
import { SectionHeader } from "@/components/section-header";
import { SidewaysList } from "@/components/sideways-list";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { savedArea } from "@/jobs/area";
import { categorySlugs } from "@/jobs/categories";
import { isWithinDays } from "@/jobs/format-job";
import type { SearchParams } from "@/jobs/job-filters";
import { useDistrictName, useJobSection } from "@/jobs/queries";
import { useStore } from "@/storage/store";
import { useTheme } from "@/theme/theme";

/** As in the design, which leaves out IT and office: few of those jobs are part-time or for one day */
const shownCategories = categorySlugs.filter((slug) => slug !== "it" && slug !== "office");

export default function DiscoverScreen() {
  const { discover } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const online = useIsOnline();
  const area = useStore(savedArea);
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const districts = area ? [area] : undefined;
  const oneDay = useJobSection({ types: ["ONE_DAY"], sort: "workStart", districts });
  const recent = useJobSection({ types: ["FULL_TIME", "PART_TIME"], districts });

  const openJob = (job: Job) => router.push({ pathname: "/job/[id]", params: { id: job.id } });
  const search = (params: SearchParams & { focus?: string } = {}) =>
    router.push({ pathname: "/search", params: { ...params, ...(area ? { districts: area } : {}) } });
  const refetch = () =>
    Promise.all([oneDay.refetch(), recent.refetch(), queryClient.invalidateQueries({ queryKey: ["jobs", "nearby"] })]);

  async function refresh() {
    setRefreshing(true);
    // Without internet the request would wait for it, and the spinner with it
    if (online) await refetch();
    setRefreshing(false);
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.actionPrimary}
          colors={[colors.actionPrimary]}
          progressBackgroundColor={colors.surface}
        />
      }
    >
      <TopBar />
      <OfflineNoticeWhen shown={Boolean(oneDay.data || recent.data)} />
      <Text variant="display" accessibilityRole="header" style={styles.title}>
        {discover.title}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={discover.openSearch}
        onPress={() => search({ focus: "1" })}
        style={({ pressed }) => [styles.search, { backgroundColor: colors.surfaceMuted }, pressed && styles.pressed]}
      >
        <Icon name="search" size={22} color={colors.textPrimary} strokeWidth={2} />
        <Text color="textSecondary" style={styles.searchText}>
          {discover.searchPlaceholder}
        </Text>
      </Pressable>
      <SidewaysList>
        {shownCategories.map((slug) => (
          <CategoryTile key={slug} slug={slug} onPress={() => search({ categories: slug })} />
        ))}
      </SidewaysList>

      {!oneDay.data && !recent.data && !(online && (oneDay.isLoading || recent.isLoading)) ? (
        <LoadProblem error={recent.error ?? oneDay.error} onRetry={refetch} />
      ) : (
        <Sections
          oneDayJobs={oneDay.data ?? (oneDay.error ? [] : null)}
          recentJobs={recent.data ?? (recent.error ? [] : null)}
          onOpenJob={openJob}
          onSearch={search}
          onOpenMap={() => router.navigate("/map")}
        />
      )}
    </Screen>
  );
}

const OfflineNoticeWhen = ({ shown }: { shown: boolean }) => (shown ? <OfflineNotice /> : null);

function TopBar() {
  const { discover, applications } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const districtName = useDistrictName();
  const area = useStore(savedArea);
  const [choosing, setChoosing] = useState(false);
  const areaName = area ? districtName(area) : discover.wholeCountry;

  return (
    <View style={styles.topBar}>
      <Logo />
      <View style={styles.topBarEnd}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={fill(discover.area, { name: areaName })}
          onPress={() => setChoosing(true)}
          style={({ pressed }) => [styles.area, { backgroundColor: colors.surfaceMuted }, pressed && styles.pressed]}
        >
          <Icon name="pin" size={17} color={colors.textLink} strokeWidth={2} />
          <Text variant="small" weight="700" numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.areaName}>
            {area ? areaName : discover.chooseArea}
          </Text>
        </Pressable>
        <IconButton
          icon="bell"
          label={applications.title}
          color={colors.textPrimary}
          onPress={() => router.navigate("/applications")}
        />
      </View>
      <AreaSheet visible={choosing} onClose={() => setChoosing(false)} />
    </View>
  );
}

type SectionsProps = {
  /** null while loading */
  oneDayJobs: Job[] | null;
  recentJobs: Job[] | null;
  onOpenJob: (job: Job) => void;
  onSearch: (params?: SearchParams) => void;
  onOpenMap: () => void;
};

function Sections({ oneDayJobs, recentJobs, onOpenJob, onSearch, onOpenMap }: SectionsProps) {
  const { discover } = useStrings();
  const thisWeek = oneDayJobs?.filter((job) => job.workStart && isWithinDays(job.workStart, 7)) ?? null;
  const onMap = [...(recentJobs ?? []), ...(oneDayJobs ?? [])].filter((job) => job.position);

  if (thisWeek?.length === 0 && recentJobs?.length === 0) {
    return (
      <EmptyState
        icon="search"
        title={discover.noJobs}
        text={discover.noJobsHint}
        action={{ label: discover.seeAll, onPress: () => onSearch() }}
      />
    );
  }

  return (
    <>
      {thisWeek?.length !== 0 && (
        <>
          <SectionHeader
            title={discover.oneDayThisWeek}
            action={{ label: discover.seeAll, onPress: () => onSearch({ types: "ONE_DAY" }) }}
          />
          <SidewaysList>
            {thisWeek ? (
              thisWeek.map((job) => <JobCard key={job.id} job={job} onPress={() => onOpenJob(job)} />)
            ) : (
              <JobCardPlaceholders />
            )}
          </SidewaysList>
        </>
      )}
      <NearbySection samples={onMap} onOpenJob={onOpenJob} onOpenMap={onOpenMap} />
      {recentJobs?.length !== 0 && (
        <>
          <SectionHeader title={discover.newJobs} action={{ label: discover.seeAll, onPress: () => onSearch() }} />
          {recentJobs ? (
            recentJobs.map((job) => <JobRow key={job.id} job={job} onPress={() => onOpenJob(job)} />)
          ) : (
            <JobRowPlaceholders count={4} />
          )}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  topBarEnd: { flexDirection: "row", alignItems: "center", flexShrink: 1, gap: spacing.xxs, marginRight: -11 },
  area: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    gap: 6,
    minHeight: size.touchTarget,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
  },
  areaName: { flexShrink: 1 },
  title: { marginTop: spacing.xl, marginBottom: spacing.md },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 58,
    paddingHorizontal: 18,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
  },
  searchText: { flex: 1 },
  pressed: { opacity: 0.7 },
});
