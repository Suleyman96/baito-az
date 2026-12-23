import type { JobCard as Job } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { fill, useStrings } from "@/i18n";
import { nearbyKm, useNearbyJobs } from "@/jobs/queries";
import { useUserPosition } from "@/location/position";
import { useFindMe } from "@/location/use-find-me";
import { regionOf, type Point } from "@/map/areas";
import { hasMap } from "@/map/available";

import { Button } from "./button";
import { JobMap } from "./job-map";
import { JobRow } from "./job-row";
import { MapPreview } from "./map-preview";
import { JobRowPlaceholders } from "./placeholders";
import { SectionHeader } from "./section-header";
import { Text } from "./text";

const shownJobs = 3;

type NearbySectionProps = {
  /** Any jobs with a position, for the drawing shown while the user's position is unknown */
  samples: Job[];
  onOpenJob: (job: Job) => void;
  onOpenMap: () => void;
};

/** "Nearby" on the home screen: the nearest jobs, or an invitation to look for them */
export function NearbySection({ samples, onOpenJob, onOpenMap }: NearbySectionProps) {
  const { discover, map } = useStrings();
  const position = useUserPosition();
  const nearby = useNearbyJobs(shownJobs);
  const { findMe, finding, locationSheet } = useFindMe();

  if (position && nearby.error && !nearby.data) return null;
  if (!position && samples.length === 0) return null;
  return (
    <>
      <SectionHeader title={discover.nearby} action={{ label: discover.openMap, onPress: onOpenMap }} />
      {!position ? (
        <>
          <MapPreview jobs={samples} onPress={onOpenMap} />
          <View style={styles.find}>
            <Button variant="quiet" label={map.nearMe} busy={finding} onPress={() => findMe()} />
          </View>
        </>
      ) : !nearby.data ? (
        <JobRowPlaceholders count={shownJobs} />
      ) : nearby.data.length === 0 ? (
        <Text color="textSecondary" style={styles.none}>
          {fill(map.noneNearby, { km: nearbyKm })}
        </Text>
      ) : (
        <>
          {hasMap && <SmallMap jobs={nearby.data} position={position} onPress={onOpenMap} />}
          {nearby.data.map((job) => (
            <JobRow key={job.id} job={job} onPress={() => onOpenJob(job)} />
          ))}
        </>
      )}
      {locationSheet}
    </>
  );
}

function SmallMap({ jobs, position, onPress }: { jobs: Job[]; position: Point; onPress: () => void }) {
  const { discover } = useStrings();
  const pins = jobs.flatMap(({ position: place, ...job }) => (place ? [{ ...job, position: place }] : []));
  return (
    <View style={styles.map}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <JobMap
          key={jobs.map(({ id }) => id).join()}
          initialRegion={regionOf([position, ...pins.map((pin) => pin.position)])}
          pins={pins}
          showsUser
        />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={discover.openMap} onPress={onPress} style={StyleSheet.absoluteFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  find: { marginTop: spacing.sm },
  none: { marginTop: spacing.xs },
  map: { height: 190, borderRadius: radius.card, overflow: "hidden" },
});
