import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";
import MapView, { Callout, Circle, Marker } from "react-native-maps";

import type { PinGroup } from "@/map/areas";
import { useTheme } from "@/theme/theme";

import { approximateRadiusMetres, PinFace, usePinGroups, usePinTexts, type AnyPin, type JobMapProps } from "./job-map-parts";

/** Pay, or professions, on Apple's map. Android has its own: job-map.android.tsx */
export function JobMap<Pin extends AnyPin>({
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
  const { groups, circles, setRegion, setMapSize } = usePinGroups({ initialRegion, pins, selectedId });

  return (
    <MapView
      // The library's map can do more than the app uses
      ref={ref as React.Ref<MapView>}
      style={StyleSheet.absoluteFill}
      initialRegion={initialRegion}
      userInterfaceStyle={mode}
      showsUserLocation={showsUser}
      showsMyLocationButton={false}
      showsPointsOfInterests={false}
      showsCompass={false}
      rotateEnabled={false}
      pitchEnabled={false}
      scrollEnabled={interactive}
      zoomEnabled={interactive}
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
      {circles.map(({ id, latitude, longitude }) => (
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

type GroupMarkerProps = { group: PinGroup<AnyPin>; selected: boolean; onPress?: () => void };

function GroupMarker({ group, selected, onPress }: GroupMarkerProps) {
  const { spokenLabel, ...face } = usePinTexts(group);
  return (
    <Marker
      identifier={group.id}
      coordinate={group}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 2 : 1}
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      // Apple's map speaks only its own title, which would also open a bubble: see the empty one below
      title={spokenLabel}
    >
      <PinFace {...face} selected={selected} />
      <Callout tooltip>
        <View style={styles.emptyBubble} />
      </Callout>
    </Marker>
  );
}

const styles = StyleSheet.create({
  emptyBubble: { width: 1, height: 1 },
});
