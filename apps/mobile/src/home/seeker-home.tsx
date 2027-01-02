import type { JobCard as Job } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";

import { useIsOnline } from "@/api/query-client";
import { CategoryTile } from "@/components/category-tile";
import { EmptyState } from "@/components/empty-state";
import { JobCard } from "@/components/job-card";
import { JobRow } from "@/components/job-row";
import { JobCardPlaceholders, JobRowPlaceholders } from "@/components/placeholders";
import { MenuRow } from "@/components/menu-row";
import { NearbySection } from "@/components/nearby-section";
import { LoadProblem, OfflineNotice } from "@/components/problem";
import { Screen } from "@/components/screen";
import { SectionHeader } from "@/components/section-header";
import { SidewaysList } from "@/components/sideways-list";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { savedArea } from "@/jobs/area";
import { categorySlugs } from "@/jobs/categories";
import type { SearchParams } from "@/jobs/job-filters";
import { useJobSection } from "@/jobs/queries";
import { useStore } from "@/storage/store";
import { useTheme } from "@/theme/theme";

import { SearchButton } from "./search-button";
import { TopBar } from "./top-bar";
import { VisitorQuestion, VisitorSwitch } from "./visitor-choice";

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
      <TopBar withArea />
      <VisitorSwitch />
      <OfflineNoticeWhen shown={Boolean(oneDay.data || recent.data)} />
      <Text variant="display" accessibilityRole="header" style={styles.title}>
        {discover.title}
      </Text>
      <VisitorQuestion />
      <SearchButton label={discover.openSearch} placeholder={discover.searchPlaceholder} onPress={() => search({ focus: "1" })} />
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
  // Room for the dot of "İ"
  title: { marginTop: spacing.lg, marginBottom: spacing.md, lineHeight: 50 },
  companies: { marginTop: spacing.xl },
});
