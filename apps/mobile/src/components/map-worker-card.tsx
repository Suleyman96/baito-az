import type { WorkerPin } from "@baito/contracts";
import { StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";
import { useProfessionName } from "@/workers/professions";

import { MapCard } from "./map-card";
import { Text } from "./text";

/** Who the chosen pin is, without a name: the map shows none, as on the website */
export function MapWorkerCard({ pin, onPress, onClose }: { pin: WorkerPin; onPress: () => void; onClose: () => void }) {
  const { map } = useStrings().workers;
  const profession = useProfessionName()(pin.profession);
  const place = formatPlace(pin, useDistrictName());
  return (
    <MapCard label={[map.openProfile, profession, place, map.approximate].join(", ")} onPress={onPress} onClose={onClose}>
      <View style={styles.details}>
        <Text variant="bodyStrong">{profession}</Text>
        <Text variant="small" weight="600" color="textPlace">
          {place}
        </Text>
        <Text variant="small" color="textSecondary">
          {map.approximate}
        </Text>
        <Text variant="label" color="textLink">
          {map.openProfile}
        </Text>
      </View>
    </MapCard>
  );
}

const styles = StyleSheet.create({ details: { flex: 1, minWidth: 0, gap: 4 } });
