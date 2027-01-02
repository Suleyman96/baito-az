import type { WorkerPin } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/empty-state";
import { IconButton } from "@/components/icon-button";
import { JobMap } from "@/components/job-map";
import type { JobMapHandle } from "@/components/job-map-parts";
import { LocateButton, MapNotice, raisedStyle, SamePlaceSheet } from "@/components/map-screen-parts";
import { MapWorkerCard } from "@/components/map-worker-card";
import { LoadProblem } from "@/components/problem";
import { Screen, useGoBack } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";
import { useUserPosition } from "@/location/position";
import { useFindMe } from "@/location/use-find-me";
import { azerbaijan, fitRegion, isOnePlace, nearbyRegion, regionOf, type PinGroup, type Region } from "@/map/areas";
import { hasMap } from "@/map/available";
import { useTheme } from "@/theme/theme";
import { useProfessionName } from "@/workers/professions";
import { useWorkerPins, useWorkersQuery } from "@/workers/queries";
import {
  countWorkerFilters,
  noWorkerFilters,
  readWorkerParams,
  toWorkerParams,
  type WorkerFilters,
  type WorkerSearchParams,
} from "@/workers/worker-filters";
import { WorkerSearchBar } from "@/workers/worker-search-bar";

/** The workers on the map */
export default function WorkersMapScreen() {
  const [filters, setFilters] = useState(readWorkerParams(useLocalSearchParams<WorkerSearchParams>()));
  return hasMap ? <WorkersMap filters={filters} onChange={setFilters} /> : <NoMap filters={filters} />;
}

/** A build without a map: the same people are in the list */
function NoMap({ filters }: { filters: WorkerFilters }) {
  const { map, workers: texts } = useStrings();
  const router = useRouter();
  return (
    <Screen back title={texts.mapTitle}>
      <EmptyState
        icon="map"
        title={map.unavailable}
        text={texts.map.unavailableText}
        action={{ label: texts.map.openList, onPress: () => router.replace({ pathname: "/workers", params: toWorkerParams(filters) }) }}
      />
    </Screen>
  );
}

/** Everyone found, and for one village also what is around it */
function regionOfWorkers(pins: WorkerPin[]): Region {
  if (pins.length === 0) return azerbaijan;
  const region = regionOf(pins.map(({ position }) => position));
  return { ...region, latitudeDelta: Math.max(region.latitudeDelta, 0.3), longitudeDelta: Math.max(region.longitudeDelta, 0.3) };
}

function WorkersMap({ filters, onChange }: { filters: WorkerFilters; onChange: (filters: WorkerFilters) => void }) {
  const strings = useStrings();
  const { workers: texts } = strings;
  const router = useRouter();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const screenSize = useWindowDimensions();
  const map = useRef<JobMapHandle>(null);
  const position = useUserPosition();
  const { findMe, finding, locationSheet } = useFindMe(texts.location);
  const [selected, setSelected] = useState<WorkerPin | null>(null);
  const [samePlace, setSamePlace] = useState<WorkerPin[] | null>(null);

  const query = useWorkersQuery(filters);
  const pins = useWorkerPins(query);
  const items = pins.data?.items;
  const filtered = filters.text.trim() !== "" || countWorkerFilters(filters) > 0;

  const goTo = (region: Region) => map.current?.animateToRegion(region, 350);

  // Another search shows everyone it found. The first one is where the map starts
  const found = items && !pins.isPlaceholderData ? JSON.stringify(query) : null;
  const shownSearch = useRef<string | null>(null);
  useEffect(() => {
    if (!found || !items || found === shownSearch.current) return;
    const isFirst = shownSearch.current === null;
    shownSearch.current = found;
    if (!isFirst && items.length > 0) map.current?.animateToRegion(fitRegion(regionOfWorkers(items), screenSize), 350);
  }, [found, items, screenSize]);

  function changeFilters(next: WorkerFilters) {
    setSelected(null);
    onChange(next);
  }

  function openWorker({ id }: WorkerPin) {
    setSamePlace(null);
    router.push({ pathname: "/worker/[id]", params: { id } });
  }

  function pressGroup({ pins: [first, ...others] }: PinGroup<WorkerPin>) {
    if (!first) return;
    if (others.length === 0) return setSelected(first);
    const all = [first, ...others];
    setSelected(null);
    if (isOnePlace(all)) setSamePlace(all);
    else goTo(regionOf(all.map((pin) => pin.position)));
  }

  const showNearby = () =>
    findMe((place) => {
      setSelected(null);
      goTo(fitRegion(nearbyRegion(place), screenSize));
    });

  const openList = () => router.push({ pathname: "/workers", params: toWorkerParams(filters) });

  function resultLabel() {
    if (!pins.data) return texts.filters.showResults;
    const count = pins.data.items.length;
    if (count === 0) return texts.filters.showNone;
    return fill(pins.data.truncated ? texts.filters.showMore : texts.filters.show, { count });
  }

  return (
    <View style={[styles.page, { backgroundColor: colors.surfaceSubtle }]}>
      {items ? (
        <JobMap
          ref={map}
          initialRegion={fitRegion(regionOfWorkers(items), screenSize)}
          pins={items}
          selectedId={selected?.id}
          onPressGroup={pressGroup}
          onPressMap={() => setSelected(null)}
          showsUser={position !== null}
          padding={{ top: insets.top + 70, bottom: insets.bottom }}
        />
      ) : (
        <View style={[styles.problem, { paddingTop: insets.top + 90 }]}>
          <LoadProblem error={pins.error} loading={pins.isFetching} onRetry={pins.refetch} />
        </View>
      )}
      <View style={[styles.top, { paddingTop: insets.top + spacing.xs }]} pointerEvents="box-none">
        <View style={styles.bar}>
          <View style={[styles.back, raisedStyle, { backgroundColor: colors.surface }]}>
            <IconButton icon="back" label={strings.back} color={colors.textPrimary} onPress={goBack} />
          </View>
          <WorkerSearchBar
            filters={filters}
            onChange={changeFilters}
            resultLabel={resultLabel()}
            fieldStyle={[styles.field, raisedStyle]}
          />
        </View>
        {items && (
          <MapNotice
            error={pins.error}
            loading={pins.isFetching}
            action={
              pins.data?.truncated
                ? { label: fill(texts.map.tooMany, { count: items.length }), onPress: openList }
                : items.length === 0 && filtered
                  ? { label: `${texts.noResults}. ${strings.search.clearAll}`, onPress: () => changeFilters(noWorkerFilters) }
                  : undefined
            }
            text={items.length === 0 ? texts.noResults : undefined}
            onRetry={pins.refetch}
          />
        )}
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.xl }]} pointerEvents="box-none">
        <LocateButton label={texts.map.nearMe} busy={finding} onPress={showNearby} />
        {selected && <MapWorkerCard pin={selected} onPress={() => openWorker(selected)} onClose={() => setSelected(null)} />}
      </View>
      <SamePlaceSheet
        title={fill(texts.map.samePlace, { count: samePlace?.length ?? 0 })}
        pins={samePlace}
        renderPin={(pin) => <WorkerOfPlace pin={pin} />}
        onPick={openWorker}
        onClose={() => setSamePlace(null)}
      />
      {locationSheet}
    </View>
  );
}

function WorkerOfPlace({ pin }: { pin: WorkerPin }) {
  const professionName = useProfessionName();
  const districtName = useDistrictName();
  return (
    <>
      <Text variant="bodyStrong" style={styles.profession}>
        {professionName(pin.profession)}
      </Text>
      <Text variant="small" weight="600" color="textPlace" style={styles.profession}>
        {formatPlace(pin, districtName)}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  problem: { flex: 1, paddingHorizontal: spacing.lg },
  top: { position: "absolute", top: 0, left: 0, right: 0, gap: spacing.xs },
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.md },
  back: { borderRadius: radius.full },
  field: { borderRadius: radius.control },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, gap: spacing.sm, padding: spacing.md },
  profession: { flexShrink: 1 },
});
