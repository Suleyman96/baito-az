import { WORKER_SORTS } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Chip } from "@/components/chip";
import { EmptyState } from "@/components/empty-state";
import { MenuRow } from "@/components/menu-row";
import { PagedScreen } from "@/components/paged-screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { useWorkers, useWorkersQuery } from "@/workers/queries";
import { noWorkerFilters, readWorkerParams, toWorkerParams, type WorkerSearchParams } from "@/workers/worker-filters";
import { WorkerRow } from "@/workers/worker-row";
import { WorkerSearchBar } from "@/workers/worker-search-bar";

/** The list of workers, with search and filters */
export default function WorkersScreen() {
  const { workers: texts, search } = useStrings();
  const router = useRouter();
  const params = useLocalSearchParams<WorkerSearchParams & { focus?: string }>();
  const [filters, setFilters] = useState(() => readWorkerParams(params));
  const list = useWorkers(useWorkersQuery(filters));
  const { workers, complete = false } = list.data ?? {};
  const count = workers?.length ?? 0;

  function resultLabel() {
    if (!workers) return texts.filters.showResults;
    if (count === 0) return texts.filters.showNone;
    return fill(complete ? texts.filters.show : texts.filters.showMore, { count });
  }

  return (
    <PagedScreen
      back
      title={texts.title}
      list={{ ...list, data: workers }}
      keyOf={({ id }) => id}
      renderItem={(worker) => (
        <WorkerRow worker={worker} onPress={() => router.push({ pathname: "/worker/[id]", params: { id: worker.id } })} />
      )}
      header={
        <>
          <View style={styles.search}>
            <WorkerSearchBar filters={filters} onChange={setFilters} resultLabel={resultLabel()} autoFocus={params.focus === "1"} />
          </View>
          <MenuRow
            icon="map"
            label={texts.onMap}
            onPress={() => router.push({ pathname: "/workers/map", params: toWorkerParams(filters) })}
          />
          <View style={styles.sorts}>
            <Text variant="small" color="textSecondary">{`${texts.sort}:`}</Text>
            {WORKER_SORTS.map((sort) => (
              <Chip
                key={sort}
                label={texts.sorts[sort]}
                accessibilityLabel={`${texts.sort}: ${texts.sorts[sort]}`}
                selected={filters.sort === sort}
                onPress={() => setFilters({ ...filters, sort })}
              />
            ))}
          </View>
          {count > 0 && (
            <Text
              variant="label"
              weight="500"
              color="textSecondary"
              accessibilityLiveRegion="polite"
              style={list.isPlaceholderData && styles.outdated}
            >
              {fill(complete ? texts.found : texts.foundMore, { count })}
            </Text>
          )}
        </>
      }
      empty={
        <EmptyState
          icon="people"
          title={texts.noResults}
          text={texts.noResultsHint}
          action={{ label: search.clearAll, onPress: () => setFilters(noWorkerFilters) }}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", marginTop: spacing.md },
  sorts: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs, marginVertical: spacing.sm },
  outdated: { opacity: 0.5 },
});
