import { spacing } from "@baito/tokens";
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
  type CameraRef,
  type LngLatBounds,
} from "@maplibre/maplibre-react-native";
import { useImperativeHandle, useMemo, useRef } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from "react-native";

import { useIsOnline } from "@/api/query-client";
import { useStrings } from "@/i18n";
import { useUserPosition } from "@/location/position";
import { placeOnMap, toBounds, type PinGroup, type Region } from "@/map/areas";
import { circleAround, useMapStyle } from "@/map/free-map-style";
import { useTheme } from "@/theme/theme";

import { Button } from "./button";
import { approximateRadiusMetres, PinFace, usePinGroups, usePinTexts, type AnyPin, type JobMapProps } from "./job-map-parts";
import { Text } from "./text";

const toLngLatBounds = (region: Region): LngLatBounds => {
  const { north, south, east, west } = toBounds(region);
  return [west, south, east, north];
};

const toRegion = ([west, south, east, north]: LngLatBounds): Region => ({
  latitude: (north + south) / 2,
  longitude: (east + west) / 2,
  latitudeDelta: north - south,
  longitudeDelta: east - west,
});

/** Pay, or professions, on the map of OpenFreeMap, the one of the website: free and without a key */
export function FreeMap<Pin extends AnyPin>({
  ref,
  initialRegion,
  pins,
  selectedId = null,
  onPressGroup,
  onPressMap,
  onRegionChange,
  showsUser = false,
  padding = { top: 0, bottom: 0 },
}: JobMapProps<Pin>) {
  const { mode, colors } = useTheme();
  const interactive = onPressGroup !== undefined;
  const style = useMapStyle(mode);
  // The rounded position that the distances use. The library's own dot would ask the phone every second
  const userPosition = useUserPosition();
  const position = showsUser ? userPosition : null;
  const camera = useRef<CameraRef>(null);
  const { groups, circles, region, setRegion, setMapSize } = usePinGroups({ initialRegion, pins, selectedId });
  const areas = useMemo(
    () => ({ type: "FeatureCollection" as const, features: circles.map((point) => circleAround(point, approximateRadiusMetres)) }),
    [circles],
  );

  useImperativeHandle(ref, () => ({
    animateToRegion: (region, duration) =>
      camera.current?.fitBounds(toLngLatBounds(region), {
        duration,
        easing: "ease",
        padding: { ...padding, left: 0, right: 0 },
      }),
  }));

  if (!style.data) return <MapWithoutStyle failed={style.isError} onRetry={interactive ? style.refetch : undefined} />;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={({ nativeEvent }) => setMapSize(nativeEvent.layout)}>
      <Map
        style={StyleSheet.absoluteFill}
        // Its pins are silent, and it introduces itself in English: see PinsForScreenReaders
        importantForAccessibility="no-hide-descendants"
        mapStyle={style.data}
        // A small map scrolls with its page, which the faster kind of view does not follow exactly
        androidView={interactive ? "surface" : "texture"}
        dragPan={interactive}
        touchZoom={interactive}
        doubleTapZoom={interactive}
        doubleTapHoldZoom={interactive}
        // North stays up: the searched rectangle would not fit a turned map
        touchRotate={false}
        touchPitch={false}
        compass={false}
        logo={false}
        attribution={false}
        onPress={onPressMap}
        onRegionDidChange={({ nativeEvent }) => {
          const next = toRegion(nativeEvent.bounds);
          setRegion(next);
          onRegionChange?.(next);
        }}
      >
        <Camera ref={camera} initialViewState={{ bounds: toLngLatBounds(initialRegion) }} />
        <GeoJSONSource id="areas" data={areas}>
          <Layer id="areas-fill" type="fill" paint={{ "fill-color": colors.actionPrimary, "fill-opacity": 0.15 }} />
          <Layer id="areas-line" type="line" paint={{ "line-color": colors.actionPrimary, "line-width": 1 }} />
        </GeoJSONSource>
        {position && (
          <GeoJSONSource id="user" data={{ type: "Point", coordinates: [position.longitude, position.latitude] }}>
            <Layer id="user-around" type="circle" paint={{ "circle-color": colors.actionPrimary, "circle-opacity": 0.2, "circle-radius": 15 }} />
            <Layer
              id="user-dot"
              type="circle"
              paint={{
                "circle-color": colors.actionPrimary,
                "circle-radius": 6,
                "circle-stroke-color": "#FFFFFF",
                "circle-stroke-width": 3,
              }}
            />
          </GeoJSONSource>
        )}
        {groups.map((group) => (
          <GroupMarker
            key={group.id}
            group={group}
            selected={group.id === selectedId}
            onPress={onPressGroup && (() => onPressGroup(group))}
          />
        ))}
      </Map>
      {onPressGroup && <PinsForScreenReaders groups={groups} region={region} onPressGroup={onPressGroup} />}
      <MapSource />
    </View>
  );
}

type GroupMarkerProps = { group: PinGroup<AnyPin>; selected: boolean; onPress?: () => void };

function GroupMarker({ group, selected, onPress }: GroupMarkerProps) {
  const { label, joined, approximate } = usePinTexts(group);
  return (
    <Marker
      id={group.id}
      lngLat={[group.longitude, group.latitude]}
      style={{ zIndex: selected ? 2 : 1 }}
      onPress={(event) => {
        // The press goes on to the map, where it means "nothing is chosen"
        event.stopPropagation();
        onPress?.();
      }}
    >
      <PinFace label={label} joined={joined} approximate={approximate} selected={selected} />
    </Marker>
  );
}

type PinsForScreenReadersProps<Pin extends AnyPin> = { groups: PinGroup<Pin>[]; region: Region; onPressGroup: (group: PinGroup<Pin>) => void };

/**
 * The library draws its pins without telling the phone their size, so a screen reader does not find them. These
 * buttons lie over them unseen, where the map has come to rest, and let every touch through to the map.
 */
function PinsForScreenReaders<Pin extends AnyPin>({ groups, region, onPressGroup }: PinsForScreenReadersProps<Pin>) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {groups.map((group) => {
        const place = placeOnMap(group, region);
        return place && <SpokenPin key={group.id} group={group} place={place} onPress={() => onPressGroup(group)} />;
      })}
    </View>
  );
}

function SpokenPin({ group, place, onPress }: { group: PinGroup<AnyPin>; place: { x: number; y: number }; onPress: () => void }) {
  const { spokenLabel } = usePinTexts(group);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      onPress={onPress}
      style={[styles.spokenPin, { left: `${place.x * 100}%`, top: `${place.y * 100}%` }]}
    />
  );
}

/** Who made the map. They ask for these names on every map that uses their work */
function MapSource() {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => Linking.openURL("https://www.openstreetmap.org/copyright")}
      hitSlop={spacing.sm}
      style={[styles.source, { backgroundColor: colors.surface }]}
    >
      <Text style={styles.sourceText} color="textSecondary" maxFontSizeMultiplier={1.3}>
        OpenFreeMap © OpenMapTiles © OpenStreetMap
      </Text>
    </Pressable>
  );
}

function MapWithoutStyle({ failed, onRetry }: { failed: boolean; onRetry?: () => void }) {
  const { errors } = useStrings();
  const { colors } = useTheme();
  const online = useIsOnline();
  return (
    <View style={[StyleSheet.absoluteFill, styles.withoutStyle, { backgroundColor: colors.surfaceSubtle }]}>
      {failed ? (
        <>
          <Text color="textSecondary">{errors.title}</Text>
          {onRetry && <Button variant="quiet" label={errors.retry} onPress={onRetry} />}
        </>
      ) : online ? (
        <ActivityIndicator accessibilityLabel={errors.loading} color={colors.actionPrimary} />
      ) : (
        // The map screen says it itself
        !onRetry && <Text color="textSecondary">{errors.offlineTitle}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  spokenPin: { position: "absolute", width: 64, height: 44, marginLeft: -32, marginTop: -22 },
  source: { position: "absolute", left: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, opacity: 0.85 },
  sourceText: { fontSize: 10, lineHeight: 13 },
  withoutStyle: { alignItems: "center", justifyContent: "center", gap: spacing.sm },
});
