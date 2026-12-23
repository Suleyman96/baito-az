import { spacing } from "@baito/tokens";
import { useState, type ReactElement } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useIsOnline } from "@/api/query-client";
import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { Button } from "./button";
import { JobRowPlaceholders } from "./placeholders";
import { LoadProblem, OfflineNotice } from "./problem";
import { screenTitleStyle } from "./screen";
import { Text } from "./text";

/** The part of an infinite query that the list needs */
type PagedList<Item> = {
  data: Item[] | undefined;
  error: Error | null;
  hasNextPage: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => unknown;
  refetch: () => Promise<unknown>;
};

type PagedScreenProps<Item> = {
  title: string;
  list: PagedList<Item>;
  keyOf: (item: Item) => string;
  renderItem: (item: Item) => ReactElement;
  empty: ReactElement;
};

/** One of the user's own lists: loads page by page, and again when pulled down */
export function PagedScreen<Item>({ title, list, keyOf, renderItem, empty }: PagedScreenProps<Item>) {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const online = useIsOnline();
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    if (online) await list.refetch();
    setRefreshing(false);
  }

  function loadMore() {
    // After a failure the user decides when to try again
    if (list.hasNextPage && !list.isFetching && !list.isFetchNextPageError) list.fetchNextPage();
  }

  return (
    <FlatList
      testID="list"
      data={list.data ?? []}
      keyExtractor={keyOf}
      renderItem={({ item }) => renderItem(item)}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm }]}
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
          <Text variant="heading" accessibilityRole="header" style={screenTitleStyle}>
            {title}
          </Text>
          {list.data && <OfflineNotice />}
        </>
      }
      ListEmptyComponent={
        list.data ? (
          empty
        ) : online && !list.error ? (
          <JobRowPlaceholders count={5} />
        ) : (
          <LoadProblem error={list.error} onRetry={list.refetch} />
        )
      }
      ListFooterComponent={
        list.isFetchingNextPage ? (
          <ActivityIndicator accessibilityLabel={strings.errors.loading} color={colors.actionPrimary} style={styles.more} />
        ) : list.isFetchNextPageError ? (
          <View style={styles.more}>
            <Text color="textSecondary" style={styles.centered}>
              {strings.search.loadMoreFailed}
            </Text>
            <Button variant="quiet" label={strings.errors.retry} onPress={() => list.fetchNextPage()} />
          </View>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  more: { gap: spacing.sm, paddingVertical: spacing.xl },
  centered: { textAlign: "center" },
});
