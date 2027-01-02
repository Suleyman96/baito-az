import { spacing } from "@baito/tokens";
import { useState, type ReactElement, type ReactNode } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useIsOnline } from "@/api/query-client";
import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { Button } from "./button";
import { IconButton } from "./icon-button";
import { JobRowPlaceholders } from "./placeholders";
import { LoadProblem, OfflineNotice } from "./problem";
import { screenTitleStyle, useGoBack } from "./screen";
import { StatusBarCover } from "./status-bar-cover";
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
  /** Shows a back button above the title. A function where "back" would not lead to where the user came from */
  back?: boolean | (() => void);
  /** Under the title */
  header?: ReactNode;
  list: PagedList<Item>;
  keyOf: (item: Item) => string;
  renderItem: (item: Item) => ReactElement;
  empty: ReactElement;
};

/** One of the user's own lists: loads page by page, and again when pulled down */
export function PagedScreen<Item>({
  title,
  back = false,
  header,
  list,
  keyOf,
  renderItem,
  empty,
}: PagedScreenProps<Item>) {
  const strings = useStrings();
  const goBack = useGoBack();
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
    <View style={styles.page}>
      <FlatList
        testID="list"
        data={list.data ?? []}
        keyExtractor={keyOf}
        renderItem={({ item }) => renderItem(item)}
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm }]}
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
            {back && (
              <View style={styles.back}>
                <IconButton icon="back" label={strings.back} color={colors.textPrimary} onPress={typeof back === "function" ? back : goBack} />
              </View>
            )}
            <Text variant="heading" accessibilityRole="header" style={screenTitleStyle}>
              {title}
            </Text>
            {list.data && <OfflineNotice />}
            {header}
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
            <ActivityIndicator
              accessibilityLabel={strings.errors.loading}
              color={colors.actionPrimary}
              style={styles.more}
            />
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
      <StatusBarCover />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  // The arrow, not its touch area, lines up with the page margin
  back: { marginLeft: -12, alignItems: "flex-start" },
  more: { gap: spacing.sm, paddingVertical: spacing.xl },
  centered: { textAlign: "center" },
});
