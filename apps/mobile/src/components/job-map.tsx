import type { JobPin } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { useEffect, useMemo, useState, type Ref } from "react";
import { Platform, StyleSheet, View } from "react-native";
import MapView, { Callout, Circle, Marker } from "react-native-maps";

import { fill, useStrings } from "@/i18n";
import { formatPay } from "@/jobs/format-job";
import { useConfig, useDistrictName } from "@/jobs/queries";
import { groupPins, nearestPlace, type PinGroup, type Point, type Region } from "@/map/areas";
import { useTheme } from "@/theme/theme";

import { Text } from "./text";

type JobMapProps = {
  ref?: Ref<MapView>;
  initialRegion: Region;
  pins: JobPin[];
  selectedId?: string | null;
  /** Left out for a small map that only shows where something is */
  onPressGroup?: (group: PinGroup) => void;
  onPressMap?: () => void;
  onRegionChange?: (region: Region) => void;
  /** The phone's own blue dot. The map draws it itself; the app does not see the exact position */
  showsUser?: boolean;
  /** What covers the map's edges, so that its legal text stays readable */
  padding?: { top: number; bottom: number };
};

/** Up to how far the point of an approximate job is from the real place; the server rounds to a grid of about 1 km */
const approximateRadiusMetres = 1000;
/** From here on the circle is large enough to be seen */
const circlesBelowDelta = 0.4;

/** Pay on the map. Pins that would cover each other become one with their number */
export function JobMap({
  ref,
  initialRegion,
  pins,
  selectedId = null,
  onPressGroup,
  onPressMap,
  onRegionChange,
  showsUser = false,
  padding = { top: 0, bottom: 0 },
}: JobMapProps) {
  const { mode, colors } = useTheme();
  const interactive = onPressGroup !== undefined;
  const [region, setRegion] = useState(initialRegion);
  const [mapSize, setMapSize] = useState({ width: 390, height: 600 });
  const groups = useMemo(() => groupPins(pins, region, mapSize, selectedId), [pins, region, mapSize, selectedId]);
  const circles = groups.filter(({ pins: [pin, second] }) => pin?.position.approximate && !second);

  return (
    <MapView
      ref={ref}
      style={StyleSheet.absoluteFill}
      initialRegion={initialRegion}
      userInterfaceStyle={mode}
      showsUserLocation={showsUser}
      showsMyLocationButton={false}
      showsPointsOfInterests={false}
      showsCompass={false}
      toolbarEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
      scrollEnabled={interactive}
      zoomEnabled={interactive}
      liteMode={!interactive}
      mapPadding={{ ...padding, left: spacing.xs, right: spacing.xs }}
      onLayout={({ nativeEvent }) => setMapSize(nativeEvent.layout)}
      onRegionChangeComplete={(next) => {
        setRegion(next);
        onRegionChange?.(next);
      }}
      onPress={({ nativeEvent }) => {
        // Apple Maps reports a tap on a pin here too
        if (nativeEvent.action !== "marker-press") onPressMap?.();
      }}
    >
      {region.latitudeDelta < circlesBelowDelta &&
        circles.map(({ id, latitude, longitude }) => (
          <Circle
            key={`circle-${id}`}
            center={{ latitude, longitude }}
            radius={approximateRadiusMetres}
            strokeColor={colors.actionPrimary}
            strokeWidth={1}
            fillColor={`${colors.actionPrimary}26`}
          />
        ))}
      {groups.map((group) => (
        <GroupMarker
          key={group.id}
          group={group}
          selected={group.id === selectedId}
          onPress={onPressGroup && (() => onPressGroup(group))}
        />
      ))}
    </MapView>
  );
}

/** A pin knows only its point. The nearest district centre tells where that is without looking at the map */
function useNearestDistrict() {
  const strings = useStrings();
  const districtName = useDistrictName();
  const districts = useConfig().data?.districts ?? [];
  return (point: Point) => {
    const nearest = nearestPlace(point, districts);
    return nearest && fill(strings.map.near, { place: districtName(nearest.slug) });
  };
}

type GroupMarkerProps = { group: PinGroup; selected: boolean; onPress?: () => void };

function GroupMarker({ group, selected, onPress }: GroupMarkerProps) {
  const strings = useStrings();
  const { mode, colors } = useTheme();
  const [pin, ...others] = group.pins;
  const joined = others.length > 0;
  const approximate = !joined && pin?.position.approximate === true;
  const text = joined ? fill(strings.map.group, { count: group.pins.length }) : pin ? formatPay(pin, strings) : "";
  const label = approximate ? `≈ ${text}` : text;
  const spokenLabel = [!joined && pin?.title, text, useNearestDistrict()(group), approximate && strings.map.approximate]
    .filter(Boolean)
    .join(", ");
  const tracksViewChanges = useRedraw(`${label} ${selected} ${mode}`);

  return (
    <Marker
      identifier={group.id}
      coordinate={group}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 2 : 1}
      tracksViewChanges={tracksViewChanges}
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      // Apple's and Google's maps speak only their own title, which would also open a bubble: see the empty one below
      title={spokenLabel}
    >
      <View style={styles.touchArea}>
        <View
          style={[
            styles.pin,
            { backgroundColor: colors.surface, borderColor: colors.surface },
            joined && { backgroundColor: colors.actionStrong, borderColor: colors.surface },
            approximate && [styles.approximate, { borderColor: colors.actionPrimary }],
            selected && { backgroundColor: colors.actionPrimary, borderColor: colors.surface },
          ]}
        >
          <Text
            variant="small"
            weight="800"
            color={selected ? "onActionPrimary" : joined ? "onActionStrong" : "textPrimary"}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            {label}
          </Text>
        </View>
      </View>
      <Callout tooltip>
        <View style={styles.emptyBubble} />
      </Callout>
    </Marker>
  );
}

/** Android draws a pin as a picture, and drawing it again all the time makes the map slow: only after a change */
function useRedraw(content: string) {
  const [drawn, setDrawn] = useState<string | null>(null);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const timer = setTimeout(() => setDrawn(content), 500);
    return () => clearTimeout(timer);
  }, [content]);
  return drawn !== content;
}

const styles = StyleSheet.create({
  touchArea: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  pin: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 2,
    boxShadow: "0 3px 10px rgba(11, 27, 51, 0.25)",
  },
  // Not zero, which Android cannot draw
  emptyBubble: { width: 1, height: 1 },
  approximate: { borderStyle: "dashed", borderWidth: 1.5 },
});
