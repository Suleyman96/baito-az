import { radius, spacing } from "@baito/tokens";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { useSideTexts } from "@/auth/side-texts";
import { Button } from "@/components/button";
import { Text } from "@/components/text";
import { useLanguage, useStrings } from "@/i18n";
import { useStore } from "@/storage/store";
import { useTheme } from "@/theme/theme";

import { askForPush, isPushAvailable, pushPermission } from "./push";

/**
 * Says what push messages are for, before the system asks for permission. Shown where the user is waiting for an
 * answer, and only while they are off; once refused, `onlyNew` leaves the user in peace
 */
export function PushPrompt({ onlyNew = false }: { onlyNew?: boolean }) {
  const { push, location } = useStrings();
  const sideTexts = useSideTexts();
  const language = useLanguage();
  const { colors } = useTheme();
  const permission = useStore(pushPermission);
  const [asking, setAsking] = useState(false);
  const refused = permission === "refused";
  if (!isPushAvailable() || !(permission === "ask" || (refused && !onlyNew))) return null;

  async function ask() {
    setAsking(true);
    await askForPush(language, push.channel);
    setAsking(false);
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceSubtle }]}>
      <Text variant="bodyStrong">{refused ? push.refusedTitle : sideTexts.pushTitle}</Text>
      <Text variant="small" color="textSecondary">
        {refused ? sideTexts.pushRefused : sideTexts.push}
      </Text>
      {refused ? (
        <Button variant="quiet" label={location.openSettings} onPress={() => Linking.openSettings()} />
      ) : (
        <Button variant="strong" label={push.turnOn} busy={asking} onPress={ask} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs, marginVertical: spacing.sm, padding: spacing.md, borderRadius: radius.tile },
});
