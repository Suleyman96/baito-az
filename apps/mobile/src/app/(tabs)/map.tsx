import { EMPLOYMENT_TYPES, type EmploymentType, type JobPin } from "@baito/contracts";
import { radius, size, spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip } from "@/components/chip";
import { Icon } from "@/components/icon";
import { JobMap } from "@/components/job-map";
import type { JobMapHandle } from "@/components/job-map-parts";
import { MapJobCard } from "@/components/map-job-card";
import { LocateButton, MapNotice, raisedStyle, SamePlaceSheet } from "@/components/map-screen-parts";
import { NearbyList } from "@/components/nearby-list";
import { Pay } from "@/components/pay";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { savedArea } from "@/jobs/area";
import { useConfig, useJobPins } from "@/jobs/queries";
import { getUserPosition, useUserPosition } from "@/location/position";
import { useFindMe } from "@/location/use-find-me";
import {
  azerbaijan,
  contains,
  districtRegion,
  fitRegion,
  isOnePlace,
  nearbyRegion,
  needsSearch,
  regionOf,
  toBounds,
  toSearchBounds,
  type PinGroup,
  type Point,
  type Region,
} from "@/map/areas";
import { hasMap } from "@/map/available";
import { useStore } from "@/storage/store";
import { useTheme } from "@/theme/theme";

export default function MapScreen() {
  const area = useStore(savedArea);
  const center = useConfig().data?.districts.find(({ slug }) => slug === area)?.center ?? null;
  if (!hasMap) return <NearbyList />;
  // Another district on the home screen starts the map there
  return <MapSearch key={center ? area : "all"} districtCenter={center} />;
}

function startRegion(districtCenter: Point | null): Region {
  const position = getUserPosition();
  if (position) return nearbyRegion(position);
  return districtCenter ? districtRegion(districtCenter) : azerbaijan;
}

function MapSearch({ districtCenter }: { districtCenter: Point | null }) {
  const strings = useStrings();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const map = useRef<JobMapHandle>(null);
  const position = useUserPosition();
  const { findMe, finding, locationSheet } = useFindMe();

  const screenSize = useWindowDimensions();
  const [initialRegion] = useState(() => fitRegion(startRegion(districtCenter), screenSize));
  // After a move that the app made, what the map really shows is searched without asking
  const movedByApp = useRef(true);
  const [region, setRegion] = useState(initialRegion);
  const [searched, setSearched] = useState(() => toSearchBounds(initialRegion));
  const [types, setTypes] = useState<EmploymentType[]>([]);
  const [selected, setSelected] = useState<JobPin | null>(null);
  const [samePlace, setSamePlace] = useState<JobPin[] | null>(null);

  const pins = useJobPins(searched, types);
  const { items = [], truncated = false } = pins.data ?? {};
  const nothingHere = pins.data !== undefined && !pins.isPlaceholderData && items.length === 0;
  const shown = selected && !items.some(({ id }) => id === selected.id) ? [...items, selected] : items;

  function goTo(next: Region) {
    movedByApp.current = true;
    map.current?.animateToRegion(next, 350);
    setRegion(next);
  }

  function changeRegion(next: Region) {
    setRegion(next);
    if (movedByApp.current && !contains(searched, toBounds(next))) setSearched(toSearchBounds(next));
    movedByApp.current = false;
  }

  function pressGroup({ pins: [first, ...others] }: PinGroup) {
    if (!first) return;
    if (others.length === 0) return setSelected(first);
    const all = [first, ...others];
    setSelected(null);
    if (isOnePlace(all)) setSamePlace(all);
    else goTo(regionOf(all.map((pin) => pin.position)));
  }

  function openJob({ id }: JobPin) {
    setSamePlace(null);
    router.push({ pathname: "/job/[id]", params: { id } });
  }

  function changeTypes(next: EmploymentType[]) {
    setTypes(next);
    setSelected(null);
  }

  const showNearby = () =>
    findMe((found) => {
      const next = fitRegion(nearbyRegion(found), screenSize);
      setSelected(null);
      setSearched(toSearchBounds(next));
      goTo(next);
    });

  return (
    <View style={styles.page}>
      <JobMap
        ref={map}
        initialRegion={initialRegion}
        pins={shown}
        selectedId={selected?.id}
        onPressGroup={pressGroup}
        onPressMap={() => setSelected(null)}
        onRegionChange={changeRegion}
        showsUser={position !== null}
        padding={{ top: insets.top + 120, bottom: spacing.xxs }}
      />
      <View style={[styles.top, { paddingTop: insets.top + spacing.xs }]} pointerEvents="box-none">
        <SearchButton onPress={() => router.push({ pathname: "/search", params: { focus: "1", types: types.join(",") } })} />
        <TypeChips types={types} onChange={changeTypes} />
        <MapNotice
          error={pins.error}
          loading={pins.isFetching}
          action={
            needsSearch(searched, toBounds(region), truncated)
              ? { label: strings.map.searchHere, onPress: () => setSearched(toSearchBounds(region)) }
              : undefined
          }
          text={nothingHere ? strings.map.nothingHere : truncated ? strings.map.tooMany : undefined}
          onRetry={pins.refetch}
        />
      </View>
      <View style={styles.bottom} pointerEvents="box-none">
        <LocateButton label={strings.map.nearMe} busy={finding} onPress={showNearby} />
        {selected && <MapJobCard pin={selected} onPress={() => openJob(selected)} onClose={() => setSelected(null)} />}
      </View>
      <SamePlaceSheet
        title={fill(strings.map.samePlace, { count: samePlace?.length ?? 0 })}
        pins={samePlace}
        renderPin={(pin) => <JobOfPlace pin={pin} />}
        onPick={openJob}
        onClose={() => setSamePlace(null)}
      />
      {locationSheet}
    </View>
  );
}

function SearchButton({ onPress }: { onPress: () => void }) {
  const { discover } = useStrings();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={discover.openSearch}
      onPress={onPress}
      style={({ pressed }) => [styles.search, raisedStyle, { backgroundColor: colors.surface }, pressed && styles.pressed]}
    >
      <Icon name="search" size={22} color={colors.textPrimary} strokeWidth={2} />
      <Text color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.searchText}>
        {discover.searchPlaceholder}
      </Text>
    </Pressable>
  );
}

function TypeChips({ types, onChange }: { types: EmploymentType[]; onChange: (types: EmploymentType[]) => void }) {
  const strings = useStrings();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips} contentContainerStyle={styles.chipsContent}>
      <Chip raised label={strings.allTypes} selected={types.length === 0} onPress={() => onChange([])} />
      {[...EMPLOYMENT_TYPES].reverse().map((type) => (
        <Chip
          raised
          key={type}
          label={strings.employmentType[type]}
          selected={types.includes(type)}
          onPress={() => onChange([type])}
        />
      ))}
    </ScrollView>
  );
}

function JobOfPlace({ pin }: { pin: JobPin }) {
  const strings = useStrings();
  return (
    <>
      <View style={styles.jobOfPlace}>
        <Text variant="bodyStrong">{pin.title}</Text>
        <Text variant="small" color="textSecondary">
          {strings.employmentType[pin.employmentType]}
        </Text>
      </View>
      <Pay job={pin} variant="bodyStrong" />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  pressed: { opacity: 0.7 },
  top: { position: "absolute", top: 0, left: 0, right: 0, gap: spacing.xs },
  search: {
    marginHorizontal: spacing.md,
    minHeight: size.input,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
  },
  searchText: { flex: 1 },
  chips: { flexGrow: 0 },
  // Room below for the shadow, which the list would cut off
  chipsContent: { gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.xs },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, gap: spacing.sm, padding: spacing.md, paddingBottom: spacing.xl },
  jobOfPlace: { flexShrink: 1 },
});
