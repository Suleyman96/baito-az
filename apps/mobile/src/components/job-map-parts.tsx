import type { JobPin, WorkerPin } from "@baito/contracts";
import { radius } from "@baito/tokens";
import { useMemo, useState, type Ref } from "react";
import { StyleSheet, View } from "react-native";

import { fill, useStrings } from "@/i18n";
import { formatPay, formatPlace } from "@/jobs/format-job";
import { useConfig, useDistrictName } from "@/jobs/queries";
import { groupPins, nearestPlace, payPinRoom, type PinGroup, type Point, type Region } from "@/map/areas";
import { useTheme } from "@/theme/theme";
import { useProfessionName } from "@/workers/professions";

import { Text } from "./text";

// What Apple's map (job-map.tsx) and Android's (job-map.android.tsx) have in common

export type JobMapHandle = { animateToRegion: (region: Region, duration: number) => void };

/** The map shows jobs by their pay, or people who look for work by their profession */
export type AnyPin = JobPin | WorkerPin;
const isWorker = (pin: AnyPin | undefined): pin is WorkerPin => pin !== undefined && "profession" in pin;

export type JobMapProps<Pin extends AnyPin = AnyPin> = {
  ref?: Ref<JobMapHandle>;
  initialRegion: Region;
  pins: Pin[];
  selectedId?: string | null;
  /** Left out for a small map that only shows where something is */
  onPressGroup?: (group: PinGroup<Pin>) => void;
  onPressMap?: () => void;
  onRegionChange?: (region: Region) => void;
  /** A blue dot where the user is. Apple's map draws the phone's own, whose exact position the app does not see */
  showsUser?: boolean;
  /** What covers the map's edges, so that its legal text stays readable */
  padding?: { top: number; bottom: number };
};

/** Up to how far the point of an approximate job is from the real place; the server rounds to a grid of about 1 km */
export const approximateRadiusMetres = 1000;
/** From here on the circle is large enough to be seen */
const circlesBelowDelta = 0.4;
/** A profession is longer than a pay */
const professionPinRoom = { width: 150, height: 40 };

/** Pins that would cover each other become one with their number. Only approximate jobs on their own get a circle:
 * a worker's pin is the middle of a village or a whole district, so a circle would promise too much */
export function usePinGroups<Pin extends AnyPin>({
  initialRegion,
  pins,
  selectedId = null,
}: Pick<JobMapProps<Pin>, "initialRegion" | "pins" | "selectedId">) {
  const [region, setRegion] = useState(initialRegion);
  const [mapSize, setMapSize] = useState({ width: 390, height: 600 });
  const room = isWorker(pins[0]) ? professionPinRoom : payPinRoom;
  const groups = useMemo(() => groupPins(pins, region, mapSize, selectedId, room), [pins, region, mapSize, selectedId, room]);
  const circles = useMemo(
    () =>
      region.latitudeDelta < circlesBelowDelta
        ? groups.filter(({ pins: [pin, second] }) => pin?.position.approximate && !second && !isWorker(pin))
        : [],
    [groups, region.latitudeDelta],
  );
  return { groups, circles, region, setRegion, setMapSize };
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

/** What a pin says, written and spoken */
export function usePinTexts(group: PinGroup<AnyPin>) {
  const strings = useStrings();
  const districtName = useDistrictName();
  const professionName = useProfessionName();
  const nearestDistrict = useNearestDistrict();
  const [pin, ...others] = group.pins;
  const joined = others.length > 0;
  const approximate = !joined && pin?.position.approximate === true;
  if (isWorker(pin)) {
    const profession = professionName(pin.profession);
    const professions = [...new Set(group.pins.filter(isWorker).map((worker) => professionName(worker.profession)))];
    const spokenLabel = joined
      ? `${fill(strings.workers.map.group, { count: group.pins.length })}: ${professions.slice(0, 3).join(", ")}${professions.length > 3 ? "…" : ""}`
      : [profession, formatPlace(pin, districtName), strings.map.approximate].join(", ");
    return { label: joined ? `${profession} +${others.length}` : `≈ ${profession}`, spokenLabel, joined, approximate };
  }
  const text = joined ? fill(strings.map.group, { count: group.pins.length }) : pin ? formatPay(pin, strings) : "";
  const spokenLabel = [!joined && pin?.title, text, nearestDistrict(group), approximate && strings.map.approximate]
    .filter(Boolean)
    .join(", ");
  return { label: approximate ? `≈ ${text}` : text, spokenLabel, joined, approximate };
}

type PinFaceProps = { label: string; joined: boolean; approximate: boolean; selected: boolean };

export function PinFace({ label, joined, approximate, selected }: PinFaceProps) {
  const { mode, colors } = useTheme();
  // A dark pin on a dark map needs an edge that can be seen
  const edge = mode === "dark" ? colors.borderControl : colors.surface;
  return (
    <View style={styles.touchArea}>
      <View
        style={[
          styles.pin,
          { backgroundColor: colors.surface, borderColor: edge },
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
  );
}

const styles = StyleSheet.create({
  touchArea: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  pin: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 2,
    // Written out: Android keeps the broken line of an approximate pin that becomes a group
    borderStyle: "solid",
    boxShadow: "0 3px 10px rgba(11, 27, 51, 0.25)",
  },
  approximate: { borderStyle: "dashed", borderWidth: 1.5 },
});
