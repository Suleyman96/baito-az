import { radius, spacing } from "@baito/tokens";
import { Linking, StyleSheet, View } from "react-native";

import type { Job } from "@/api/responses";
import { useStrings } from "@/i18n";
import { formatDistance, formatWalk } from "@/jobs/format-job";
import type { Region } from "@/map/areas";
import { hasMap } from "@/map/available";
import { useTheme } from "@/theme/theme";

import { Button } from "./button";
import { Icon } from "./icon";
import { JobMap } from "./job-map";
import { Text } from "./text";

/** A few streets around an exact place; the whole circle around an approximate one */
const exactDelta = 0.012;
const approximateDelta = 0.035;

/** Where the job is: its written address if the user may know it, a small map, and how far it is */
export function JobPlace({ job }: { job: Job }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const { position, address } = job;
  const way = [formatDistance(job, strings), formatWalk(job, strings)].filter(Boolean).join(" · ");
  // The sentence about the circle belongs to the map, which a phone may not have
  const approximate = hasMap && position?.approximate;
  const canShowWay = position !== null && !position.approximate;
  if (!address && way === "" && !approximate && !canShowWay) return null;

  const delta = position?.approximate ? approximateDelta : exactDelta;
  const region: Region | null = position && { ...position, latitudeDelta: delta, longitudeDelta: delta };

  function openDirections() {
    if (position) Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${position.latitude},${position.longitude}`);
  }

  return (
    <View style={[styles.place, { backgroundColor: colors.surfaceSubtle }]}>
      {hasMap && region && position && (
        // Says nothing that the text below does not
        <View style={styles.map} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <JobMap initialRegion={region} pins={[{ ...job, position }]} />
        </View>
      )}
      <View style={styles.texts}>
        {address && (
          <View style={styles.line}>
            <Icon name="pin" size={20} color={colors.textPlace} strokeWidth={2} />
            <View style={styles.lineText}>
              <Text weight="600" selectable>
                {address}
              </Text>
              {job.company.isPrivatePerson && (
                <Text variant="small" color="textSecondary">
                  {strings.job.addressForYou}
                </Text>
              )}
            </View>
          </View>
        )}
        {way !== "" && (
          <Text variant="label" color="textPlace">
            {way}
          </Text>
        )}
        {approximate && (
          <Text variant="small" color="textSecondary">
            {strings.job.approximate}
          </Text>
        )}
        {canShowWay && (
          <View style={styles.directions}>
            <Button variant="link" label={strings.job.directions} onPress={openDirections} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { marginTop: spacing.sm, borderRadius: radius.tile, overflow: "hidden" },
  map: { height: 170, overflow: "hidden" },
  texts: { gap: spacing.xs, padding: spacing.md },
  line: { flexDirection: "row", gap: spacing.xs },
  lineText: { flex: 1, gap: 2 },
  directions: { alignItems: "flex-start", marginVertical: -spacing.xs },
});
