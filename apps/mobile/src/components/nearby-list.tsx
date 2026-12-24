import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { fill, useStrings } from "@/i18n";
import { nearbyKm, useNearbyJobs } from "@/jobs/queries";
import { useUserPosition } from "@/location/position";
import { useFindMe } from "@/location/use-find-me";

import { Button } from "./button";
import { EmptyState } from "./empty-state";
import { JobRow } from "./job-row";
import { JobRowPlaceholders } from "./placeholders";
import { LoadProblem } from "./problem";
import { Screen } from "./screen";
import { Text } from "./text";

/** In place of the map in a build without one: the same jobs as a list, nearest first */
export function NearbyList() {
  const strings = useStrings();
  const { map } = strings;
  const router = useRouter();
  const position = useUserPosition();
  const nearby = useNearbyJobs(30);
  const { findMe, finding, locationSheet } = useFindMe();

  return (
    <Screen title={map.title}>
      {!position ? (
        <>
          <EmptyState icon="map" title={map.unavailable} text={map.unavailableText} />
          <View style={styles.actions}>
            <Button label={map.nearMe} busy={finding} onPress={() => findMe()} />
            <Button variant="quiet" label={strings.browseJobs} onPress={() => router.push("/search")} />
          </View>
        </>
      ) : (
        <>
          <Text color="textSecondary" style={styles.note}>
            {map.unavailableText}
          </Text>
          {nearby.data ? (
            nearby.data.length === 0 ? (
              <Text style={styles.note}>{fill(map.noneNearby, { km: nearbyKm })}</Text>
            ) : (
              nearby.data.map((job) => (
                <JobRow
                  key={job.id}
                  job={job}
                  onPress={() => router.push({ pathname: "/job/[id]", params: { id: job.id } })}
                />
              ))
            )
          ) : nearby.isLoading ? (
            <JobRowPlaceholders count={6} />
          ) : (
            <LoadProblem error={nearby.error} onRetry={nearby.refetch} />
          )}
        </>
      )}
      {locationSheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm },
  note: { marginTop: spacing.sm },
});
