import { radius, spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";

import { useIsOnline } from "@/api/query-client";
import { useRequireLogin } from "@/auth/require-login";
import { useSession } from "@/auth/session";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { EmptyState } from "@/components/empty-state";
import { MenuRow } from "@/components/menu-row";
import { JobRowPlaceholders } from "@/components/placeholders";
import { LoadProblem, OfflineNotice } from "@/components/problem";
import { Screen } from "@/components/screen";
import { SectionHeader } from "@/components/section-header";
import { SidewaysList } from "@/components/sideways-list";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { useMe } from "@/me/queries";
import { useTheme } from "@/theme/theme";
import { useProfessionGroups } from "@/workers/professions";
import { useLatestWorkers } from "@/workers/queries";
import type { WorkerSearchParams } from "@/workers/worker-filters";
import { WorkerRow } from "@/workers/worker-row";

import { SearchButton } from "./search-button";
import { TopBar } from "./top-bar";
import { VisitorSwitch } from "./visitor-choice";

/** As on the website */
const latestCount = 6;

/** For someone who looks for workers: who can work for them, and the way to their own jobs. It marks nothing as seen */
export function EmployerHome() {
  const { workers: texts, discover } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const groups = useProfessionGroups();
  const latest = useLatestWorkers(latestCount);
  const me = useMe();
  const [refreshing, setRefreshing] = useState(false);

  const openWorkers = (params: WorkerSearchParams & { focus?: string } = {}) => router.push({ pathname: "/workers", params });

  async function refresh() {
    setRefreshing(true);
    // Without internet the request would wait for it, and the spinner with it
    if (online) await Promise.all([latest.refetch(), isUser && me.refetch()]);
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
      <VisitorSwitch />
      {latest.data && <OfflineNotice />}
      <Text variant="display" accessibilityRole="header" style={styles.title}>
        {texts.homeTitle}
      </Text>
      <SearchButton label={texts.openSearch} placeholder={texts.searchPlaceholder} onPress={() => openWorkers({ focus: "1" })} />
      {groups.length > 0 && (
        <SidewaysList>
          {groups.map(({ slug, name }) => (
            <Chip key={slug} label={name} selected={false} onPress={() => openWorkers({ group: slug })} />
          ))}
        </SidewaysList>
      )}
      <View style={styles.rows}>
        <MenuRow icon="map" label={texts.onMap} onPress={() => router.push("/workers/map")} />
      </View>
      {isUser ? <OwnRows /> : <PostInvitation />}

      <SectionHeader title={texts.latest} action={{ label: discover.seeAll, onPress: () => openWorkers() }} />
      {latest.data ? (
        latest.data.length > 0 ? (
          latest.data.map((worker) => (
            <WorkerRow
              key={worker.id}
              worker={worker}
              onPress={() => router.push({ pathname: "/worker/[id]", params: { id: worker.id } })}
            />
          ))
        ) : (
          <EmptyState icon="people" title={texts.none} text={texts.noneText} />
        )
      ) : online && latest.isLoading ? (
        <JobRowPlaceholders count={4} />
      ) : (
        <LoadProblem error={latest.error} onRetry={latest.refetch} />
      )}
    </Screen>
  );
}

/** Posting a job has a tab of its own. Only counts: the lists themselves would mark what is new in them as seen */
function OwnRows() {
  const { workers: texts } = useStrings();
  const router = useRouter();
  const me = useMe().data;
  return (
    <>
      <SectionHeader title={texts.own} />
      <MenuRow
        icon="briefcase"
        label={texts.ownJobs}
        count={me?.newJobDecisions}
        countLabel={texts.news}
        onPress={() => router.navigate("/my-jobs")}
      />
      <MenuRow
        icon="people"
        label={texts.applications}
        count={me?.newApplications}
        countLabel={texts.news}
        onPress={() => router.navigate("/hiring")}
      />
      <MenuRow
        icon="send"
        label={texts.sentTitle}
        count={me?.unseenOffers}
        countLabel={texts.news}
        onPress={() => router.push("/sent-offers")}
      />
    </>
  );
}

/** For a visitor, who logs in when they want to post */
function PostInvitation() {
  const { workers: texts } = useStrings();
  const router = useRouter();
  const requireLogin = useRequireLogin();
  const { colors } = useTheme();
  return (
    <View style={[styles.invitation, { backgroundColor: colors.surfaceSubtle }]}>
      <Text variant="bodyStrong">{texts.postInvite}</Text>
      <Button label={texts.post} onPress={() => requireLogin(() => router.push("/my-job/new"))} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Room for the dot of "İ"
  title: { marginTop: spacing.lg, marginBottom: spacing.md, lineHeight: 50 },
  rows: { marginTop: spacing.sm },
  invitation: { gap: spacing.sm, marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.card },
});
