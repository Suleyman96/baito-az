import { radius, size, spacing } from "@baito/tokens";
import { useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Modal, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fill, useStrings } from "@/i18n";
import { useConfig, useDistrictName } from "@/jobs/queries";
import { useFindMe } from "@/location/use-find-me";
import { azerbaijan, nearestPlace, type Point, type Region } from "@/map/areas";
import { hasMap } from "@/map/available";
import { useTheme } from "@/theme/theme";

import { Button } from "./button";
import { FormNote } from "./form-note";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import { JobMap } from "./job-map";
import type { JobMapHandle } from "./job-map-parts";
import { Text } from "./text";

type PinMapProps = {
  value: Point | null;
  /** null only with `removable` */
  onChange: (value: Point | null) => void;
  /** The middle of the town or village, where the map starts while there is no pin. null: not known */
  start: Point | null;
  /** The pin can also be taken away again */
  removable?: boolean;
  error?: string;
};

/** A few streets, and a village with what is around it */
const pinRegion = (point: Point): Region => ({ ...point, latitudeDelta: 0.01, longitudeDelta: 0.01 });
const placeRegion = (point: Point): Region => ({ ...point, latitudeDelta: 0.05, longitudeDelta: 0.05 });

/** About 10 cm, as the website sends it */
const round = (value: number) => Number(value.toFixed(6));
/** About a metre. The map gives back its middle with tiny differences, which must not count as a moved pin */
const isSamePoint = (a: Point, b: Point) => Math.abs(a.latitude - b.latitude) < 1e-5 && Math.abs(a.longitude - b.longitude) < 1e-5;

/**
 * Chooses a point. In the page there is only a small still map, which does not catch the finger that scrolls; the pin is
 * put on a map of its own over the whole screen. Without a map, in Expo Go on Android, two buttons remain.
 */
export function PinMap({ value, onChange, start, removable = false, error }: PinMapProps) {
  const { ownJobs } = useStrings();
  const { pinMap: texts } = ownJobs;
  const { colors } = useTheme();
  const describe = useDescribePoint();
  const [choosing, setChoosing] = useState(false);

  return (
    <View style={styles.field}>
      {hasMap && value && (
        // The text below says where it is
        <View
          style={[styles.preview, { backgroundColor: colors.surfaceSubtle }]}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <JobMap key={`${value.latitude},${value.longitude}`} initialRegion={pinRegion(value)} pins={[]} />
          <CentrePin />
        </View>
      )}
      <Text variant="small" accessibilityLiveRegion="polite">
        {value ? describe(value) : texts.none}
      </Text>
      {hasMap ? (
        <Button variant="quiet" label={value ? texts.move : texts.put} onPress={() => setChoosing(true)} />
      ) : (
        <WithoutMap start={start} onPick={onChange} />
      )}
      {removable && value && <Button variant="link" label={texts.remove} onPress={() => onChange(null)} />}
      <FormNote error={error} />
      <Modal visible={choosing} animationType="slide" onRequestClose={() => setChoosing(false)} statusBarTranslucent navigationBarTranslucent>
        <PinChooser
          value={value}
          start={start}
          onClose={() => setChoosing(false)}
          onConfirm={(point) => {
            setChoosing(false);
            onChange(point);
          }}
        />
      </Modal>
    </View>
  );
}

/** "Nişan qoyulub: Şəki yaxınlığında.", for those who do not see the map */
function useDescribePoint() {
  const { ownJobs, map } = useStrings();
  const districtName = useDistrictName();
  const districts = useConfig().data?.districts ?? [];
  return (point: Point) => {
    const nearest = nearestPlace(point, districts);
    return nearest ? fill(ownJobs.pinMap.set, { place: fill(map.near, { place: districtName(nearest.slug) }) }) : ownJobs.pinMap.setSomewhere;
  };
}

type PinChooserProps = { value: Point | null; start: Point | null; onConfirm: (point: Point) => void; onClose: () => void };

/** The pin stands still in the middle, and the map moves under it: a finger does not cover the place it chooses */
function PinChooser({ value, start, onConfirm, onClose }: PinChooserProps) {
  const { ownJobs, filters } = useStrings();
  const { pinMap: texts } = ownJobs;
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const map = useRef<JobMapHandle>(null);
  const [initialRegion] = useState(() => (value ? pinRegion(value) : start ? placeRegion(start) : azerbaijan));
  const [middle, setMiddle] = useState<Point>(initialRegion);
  const { findMe, finding, locationSheet } = useFindMe(texts.location);

  function goTo(region: Region, spoken: string) {
    map.current?.animateToRegion(region, 350);
    setMiddle(region);
    AccessibilityInfo.announceForAccessibility(spoken);
  }

  function confirm() {
    if (value && isSamePoint(middle, value)) return onConfirm(value);
    onConfirm({ latitude: round(middle.latitude), longitude: round(middle.longitude) });
  }

  return (
    <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top }]} onAccessibilityEscape={onClose}>
      <View style={styles.header}>
        <Text variant="heading" accessibilityRole="header" style={styles.title}>
          {texts.title}
        </Text>
        <IconButton icon="close" label={filters.close} color={colors.textPrimary} onPress={onClose} />
      </View>
      <Text variant="small" color="textSecondary" style={styles.hint}>
        {texts.hint}
      </Text>
      <View style={styles.map}>
        <JobMap
          ref={map}
          initialRegion={initialRegion}
          pins={[]}
          // There are no pins to press; this makes the map one that can be moved
          onPressGroup={() => undefined}
          onRegionChange={({ latitude, longitude }) => setMiddle({ latitude, longitude })}
        />
        <CentrePin />
      </View>
      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.places}>
          {finding ? (
            <ActivityIndicator accessibilityLabel={texts.myPosition} color={colors.actionPrimary} style={styles.finding} />
          ) : (
            <Button variant="link" label={texts.myPosition} onPress={() => findMe((found) => goTo(pinRegion(found), texts.movedToMe))} />
          )}
          {start && <Button variant="link" label={texts.centre} onPress={() => goTo(placeRegion(start), texts.movedToCentre)} />}
        </View>
        <Button label={texts.confirm} onPress={confirm} />
      </View>
      {locationSheet}
    </View>
  );
}

function WithoutMap({ start, onPick }: { start: Point | null; onPick: (point: Point) => void }) {
  const { ownJobs } = useStrings();
  const { pinMap: texts } = ownJobs;
  const { findMe, finding, locationSheet } = useFindMe(texts.location);
  return (
    <>
      <Text variant="small" color="textSecondary">
        {texts.unavailable}
      </Text>
      <Button variant="quiet" label={texts.myPosition} busy={finding} onPress={() => findMe(onPick)} />
      {start && <Button variant="quiet" label={texts.centre} onPress={() => onPick({ latitude: start.latitude, longitude: start.longitude })} />}
      {locationSheet}
    </>
  );
}

const pinSize = 44;
/** How far down the icon's tip is, of its 24 parts */
const pinTip = (21 / 24) * pinSize;

/** Drawn over the map instead of on it, with its tip on the middle */
function CentrePin() {
  const { colors } = useTheme();
  return (
    <View style={styles.pin} pointerEvents="none">
      <Icon name="pin" size={pinSize} color={colors.actionPrimary} filled />
      <View style={[styles.hole, { backgroundColor: colors.onActionPrimary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs, marginTop: spacing.sm },
  preview: { height: 170, borderRadius: radius.tile, overflow: "hidden" },
  page: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    minHeight: 60,
    paddingLeft: spacing.lg,
    paddingRight: spacing.lg - 11,
  },
  title: { flexShrink: 1 },
  hint: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  map: { flex: 1, overflow: "hidden" },
  actions: { gap: spacing.xs, paddingTop: spacing.xs, paddingHorizontal: spacing.lg },
  places: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.lg },
  finding: { height: size.touchTarget },
  pin: { position: "absolute", left: "50%", top: "50%", width: pinSize, height: pinSize, marginLeft: -pinSize / 2, marginTop: -pinTip },
  hole: { position: "absolute", left: pinSize / 2 - 5, top: (9 / 24) * pinSize - 5, width: 10, height: 10, borderRadius: 5 },
});
