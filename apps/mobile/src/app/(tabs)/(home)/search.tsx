import { type EmploymentType, type JobCard } from "@baito/contracts";
import { radius, size, spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useIsOnline } from "@/api/query-client";
import { useRequireLogin } from "@/auth/require-login";
import { useIsEmployer } from "@/auth/seeker-only";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { EmptyState } from "@/components/empty-state";
import { FilterSheet } from "@/components/filter-sheet";
import { Icon } from "@/components/icon";
import { IconButton } from "@/components/icon-button";
import { Input } from "@/components/input";
import { JobRow } from "@/components/job-row";
import { JobRowPlaceholders } from "@/components/placeholders";
import { LoadProblem, OfflineNotice } from "@/components/problem";
import { useGoBack } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import {
  changeFilters,
  countFilters,
  noFilters,
  readSearchParams,
  toJobsQuery,
  type JobFilters,
  type SearchParams,
} from "@/jobs/job-filters";
import { useJobs } from "@/jobs/queries";
import { forgetSearch, recentSearches, rememberSearch } from "@/jobs/recent-searches";
import { useUserPosition } from "@/location/position";
import { useFindMe } from "@/location/use-find-me";
import { useStore } from "@/storage/store";
import { useTheme } from "@/theme/theme";

/** Long enough to finish a word, short enough to feel immediate */
const typingPauseMs = 350;

function useSettled<Value>(value: Value, delayMs: number): Value {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

export default function SearchScreen() {
  const isEmployer = useIsEmployer();
  const strings = useStrings();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const online = useIsOnline();
  const requireLogin = useRequireLogin();
  const params = useLocalSearchParams<SearchParams & { focus?: string }>();
  const [filters, setFilters] = useState(() => readSearchParams(params));
  const [searching, setSearching] = useState(params.focus === "1");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const settledText = useSettled(filters.text, typingPauseMs);
  // An emptied field and a chosen recent search need no pause
  const text = filters.text === "" ? "" : settledText;
  const position = useUserPosition();
  const { findMe, finding, locationSheet } = useFindMe();
  const [nearestFirst, setNearestFirst] = useState(false);
  const byDistance = nearestFirst && position !== null;
  const results = useJobs({ ...toJobsQuery({ ...filters, text }), ...(byDistance ? { sort: "distance" } : {}) });
  const { jobs = [], complete = false } = results.data ?? {};

  const change = (changed: Partial<JobFilters>) => setFilters((current) => changeFilters(current, changed));

  function openJob(job: JobCard) {
    rememberSearch(filters.text);
    router.push({ pathname: "/job/[id]", params: { id: job.id } });
  }

  /** An alert is for one district and one category, so several of them mean any */
  function openAlerts() {
    const [district, otherDistrict] = filters.districts;
    const [category, otherCategory] = filters.categories;
    router.push({
      pathname: "/alerts",
      params: {
        ...(district && !otherDistrict ? { district } : {}),
        ...(category && !otherCategory ? { category } : {}),
      },
    });
  }

  async function refresh() {
    setRefreshing(true);
    if (online) await results.refetch();
    setRefreshing(false);
  }

  function loadMore() {
    // After a failure the user decides when to try again
    if (results.hasNextPage && !results.isFetching && !results.isFetchNextPageError) results.fetchNextPage();
  }

  function describeCount(all: string, more: string) {
    return fill(complete ? all : more, { count: jobs.length });
  }

  const resultLabel = !results.data
    ? strings.filters.showResults
    : jobs.length === 0
      ? strings.filters.showNone
      : describeCount(strings.filters.show, strings.filters.showMore);

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <SearchBar
          filters={filters}
          autoFocus={params.focus === "1"}
          onChangeText={(value) => change({ text: value })}
          onFocus={() => setSearching(true)}
          onSubmit={() => {
            rememberSearch(filters.text);
            setSearching(false);
          }}
          onOpenFilters={() => setFiltersOpen(true)}
        />
        <TypeTabs types={filters.types} onChange={(types) => change({ types })} />
      </View>
      <FlatList
        testID="results"
        data={jobs}
        keyExtractor={(job) => job.id}
        renderItem={({ item }) => <JobRow job={item} onPress={() => openJob(item)} />}
        contentContainerStyle={styles.results}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.actionPrimary}
            colors={[colors.actionPrimary]}
            progressBackgroundColor={colors.surface}
          />
        }
        ListHeaderComponent={
          <>
            {searching && filters.text.trim() === "" && (
              <RecentSearches
                onPick={(search) => {
                  change({ text: search });
                  rememberSearch(search);
                  setSearching(false);
                }}
              />
            )}
            {results.data && <OfflineNotice />}
            {jobs.length > 0 && (
              <View style={styles.summary}>
                <Text
                  variant="label"
                  weight="500"
                  color="textSecondary"
                  accessibilityLiveRegion="polite"
                  style={[styles.count, results.isPlaceholderData && styles.outdated]}
                >
                  {describeCount(strings.search.results, strings.search.moreResults)}
                </Text>
                {finding ? (
                  <ActivityIndicator accessibilityLabel={strings.map.finding} color={colors.actionPrimary} />
                ) : (
                  <Chip
                    label={strings.search.nearestFirst}
                    selected={byDistance}
                    onPress={() => (byDistance ? setNearestFirst(false) : findMe(() => setNearestFirst(true)))}
                  />
                )}
              </View>
            )}
            {results.data && !isEmployer && (
              <View style={styles.alert}>
                <Button variant="link" label={strings.alerts.cta} onPress={() => requireLogin(openAlerts)} />
              </View>
            )}
          </>
        }
        ListEmptyComponent={
          results.data ? (
            <EmptyState
              icon="search"
              title={strings.search.noResults}
              text={strings.search.noResultsHint}
              action={{ label: strings.search.clearAll, onPress: () => setFilters(noFilters) }}
            />
          ) : online && !results.error ? (
            <JobRowPlaceholders count={7} />
          ) : (
            <LoadProblem error={results.error} onRetry={results.refetch} />
          )
        }
        ListFooterComponent={
          results.isFetchingNextPage ? (
            <ActivityIndicator
              accessibilityLabel={strings.search.loadingMore}
              color={colors.actionPrimary}
              style={styles.more}
            />
          ) : results.isFetchNextPageError ? (
            <View style={styles.more}>
              <Text color="textSecondary" style={styles.centered}>
                {strings.search.loadMoreFailed}
              </Text>
              <Button variant="quiet" label={strings.errors.retry} onPress={results.retryNextPage} />
            </View>
          ) : undefined
        }
      />
      <FilterSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onChange={setFilters}
        resultLabel={resultLabel}
      />
      {locationSheet}
    </View>
  );
}

type SearchBarProps = {
  filters: JobFilters;
  autoFocus: boolean;
  onChangeText: (text: string) => void;
  onFocus: () => void;
  onSubmit: () => void;
  onOpenFilters: () => void;
};

function SearchBar({ filters, autoFocus, onChangeText, onFocus, onSubmit, onOpenFilters }: SearchBarProps) {
  const strings = useStrings();
  const goBack = useGoBack();
  const { colors } = useTheme();
  const count = countFilters(filters);
  return (
    <View style={styles.searchBar}>
      <View style={styles.back}>
        <IconButton icon="back" label={strings.back} color={colors.textPrimary} onPress={goBack} />
      </View>
      <View style={styles.input}>
        <Input
          icon="search"
          label={strings.discover.searchLabel}
          placeholder={strings.search.placeholder}
          clearLabel={strings.discover.clearSearch}
          value={filters.text}
          onChangeText={onChangeText}
          onFocus={onFocus}
          onSubmitEditing={onSubmit}
          autoFocus={autoFocus}
          returnKeyType="search"
          autoCorrect={false}
          maxLength={100}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={count ? fill(strings.filters.openWithCount, { count }) : strings.filters.open}
        onPress={onOpenFilters}
        style={({ pressed }) => [styles.filters, { backgroundColor: colors.actionStrong }, pressed && styles.pressed]}
      >
        <Icon name="filters" size={22} color={colors.onActionStrong} strokeWidth={2} />
        {count > 0 && (
          <View style={[styles.badge, { backgroundColor: colors.actionPrimary, borderColor: colors.background }]}>
            <Text variant="caption" weight="700" color="onActionPrimary" maxFontSizeMultiplier={1}>
              {count}
            </Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const typeTabs: EmploymentType[] = ["ONE_DAY", "PART_TIME", "FULL_TIME"];

function TypeTabs({ types, onChange }: { types: EmploymentType[]; onChange: (types: EmploymentType[]) => void }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const tabs = [
    { key: "ALL", label: strings.allTypes, selected: types.length === 0, types: [] },
    ...typeTabs.map((type) => ({
      key: type,
      label: strings.employmentType[type],
      selected: types.includes(type),
      types: [type],
    })),
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.tabs}
    >
      {tabs.map((tab) => (
        <Pressable
          key={tab.key}
          accessibilityRole="button"
          accessibilityState={{ selected: tab.selected }}
          aria-pressed={tab.selected}
          onPress={() => onChange(tab.types)}
          style={[styles.tab, { borderBottomColor: tab.selected ? colors.textLink : colors.background }]}
        >
          <Text variant="label" weight="600" maxFontSizeMultiplier={1.5} color={tab.selected ? "textPrimary" : "textPlaceholder"}>
            {tab.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function RecentSearches({ onPick }: { onPick: (search: string) => void }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const searches = useStore(recentSearches);
  if (searches.length === 0) return null;
  return (
    <View style={styles.recent}>
      <View style={styles.recentHeader}>
        <Text variant="bodyStrong" accessibilityRole="header" style={styles.recentTitle}>
          {strings.search.recent}
        </Text>
        <Button
          variant="link"
          label={strings.search.clearRecent}
          accessibilityLabel={`${strings.search.recent}: ${strings.search.clearRecent}`}
          onPress={() => recentSearches.set([])}
        />
      </View>
      {searches.map((search) => (
        <View key={search} style={[styles.recentRow, { borderBottomColor: colors.borderSubtle }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={search}
            onPress={() => onPick(search)}
            style={({ pressed }) => [styles.recentPick, pressed && styles.pressed]}
          >
            <Icon name="clock" size={20} color={colors.textPlaceholder} />
            <Text numberOfLines={1} style={styles.recentText}>
              {search}
            </Text>
          </Pressable>
          <View style={styles.recentRemove}>
            <IconButton
              icon="close"
              label={fill(strings.search.removeRecent, { text: search })}
              color={colors.textPlaceholder}
              onPress={() => forgetSearch(search)}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const pageWidth = { width: "100%", maxWidth: 640, alignSelf: "center" } as const;

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: pageWidth,
  searchBar: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.lg },
  back: { marginLeft: -12, marginRight: -4 },
  input: { flex: 1, minWidth: 0 },
  filters: {
    width: size.input,
    height: size.input,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 5,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  tabs: { gap: spacing.lg, paddingHorizontal: spacing.lg, marginTop: spacing.xs },
  tab: { minHeight: size.touchTarget, minWidth: size.touchTarget, justifyContent: "center", borderBottomWidth: 2 },
  results: { ...pageWidth, flexGrow: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  summary: {
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  count: { flexShrink: 1 },
  alert: { alignItems: "flex-start", marginTop: -spacing.xs },
  outdated: { opacity: 0.5 },
  more: { gap: spacing.sm, paddingVertical: spacing.xl },
  centered: { textAlign: "center" },
  recent: { marginTop: spacing.sm, marginBottom: spacing.xs },
  recentHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  recentTitle: { flexShrink: 1 },
  recentRow: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1 },
  // The cross, not its touch area, lines up with the page margin
  recentRemove: { marginRight: -11 },
  recentPick: { flex: 1, minHeight: size.touchTarget, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  recentText: { flex: 1 },
  pressed: { opacity: 0.6 },
});
