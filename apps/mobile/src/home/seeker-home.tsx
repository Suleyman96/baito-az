import type { JobCard as Job } from "@baito/contracts";
import { radius, size, spacing } from "@baito/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";

import { useIsOnline } from "@/api/query-client";
import { ChatsButton } from "@/chats/chats-button";
import { AreaSheet } from "@/components/area-sheet";
import { BellButton } from "@/components/bell-button";
import { CategoryTile } from "@/components/category-tile";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icon";
import { JobCard } from "@/components/job-card";
import { JobRow } from "@/components/job-row";
import { Logo } from "@/components/logo";
import { JobCardPlaceholders, JobRowPlaceholders } from "@/components/placeholders";
import { MenuRow } from "@/components/menu-row";
import { NearbySection } from "@/components/nearby-section";
import { LoadProblem, OfflineNotice } from "@/components/problem";
import { Screen } from "@/components/screen";
import { SectionHeader } from "@/components/section-header";
import { SidewaysList } from "@/components/sideways-list";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { savedArea } from "@/jobs/area";
import { categorySlugs } from "@/jobs/categories";
import type { SearchParams } from "@/jobs/job-filters";
import { useDistrictName, useJobSection } from "@/jobs/queries";
import { useStore } from "@/storage/store";
import { useTheme } from "@/theme/theme";

/** As in the design, which leaves out IT and office: few of those jobs are part-time or for one day */
const shownCategories = categorySlugs.filter((slug) => slug !== "it" && slug !== "office");

/** For someone who looks for work: categories, one-day jobs, jobs nearby and new ones */
export function SeekerHome() {
  const { discover, companies } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const online = useIsOnline();
  const area = useStore(savedArea);
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const districts = area ? [area] : undefined;
  const oneDay = useJobSection({ types: ["ONE_DAY"], sort: "workStart", districts });
  // One-day jobs too: the section above starts with the soonest, so a new job for a later day may not be in it
  const recent = useJobSection({ districts });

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
      <View style={styles.companies}>
        <MenuRow icon="building" label={companies.title} onPress={() => router.push("/companies")} />
      </View>
    </Screen>
  );
}

const OfflineNoticeWhen = ({ shown }: { shown: boolean }) => (shown ? <OfflineNotice /> : null);

function TopBar() {
  const { discover } = useStrings();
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
        <ChatsButton />
        <BellButton />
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
  // A one-day job can be in both lists
  const all = new Map([...(recentJobs ?? []), ...(oneDayJobs ?? [])].map((job) => [job.id, job]));
  const onMap = [...all.values()].filter((job) => job.position);

  if (oneDayJobs?.length === 0 && recentJobs?.length === 0) {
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
      {oneDayJobs?.length !== 0 && (
        <>
          <SectionHeader
            title={discover.oneDayJobs}
            action={{ label: discover.seeAll, onPress: () => onSearch({ types: "ONE_DAY" }) }}
          />
          <SidewaysList>
            {oneDayJobs ? (
              oneDayJobs.map((job) => <JobCard key={job.id} job={job} onPress={() => onOpenJob(job)} />)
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
  companies: { marginTop: spacing.xl },
  pressed: { opacity: 0.7 },
});
