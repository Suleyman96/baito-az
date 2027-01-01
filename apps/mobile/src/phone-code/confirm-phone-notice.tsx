import type { Me } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { useConfig } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

/** Why the number should be confirmed. Nothing once it is, or while there are no codes to do it with */
export function ConfirmPhoneNotice({ me }: { me: Me }) {
  const { phoneCode: texts } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const whatsapp = useConfig().data?.whatsapp;
  if (!whatsapp || !me.codeNumber || me.codeNumber.confirmed) return null;
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceSubtle }]}>
      <Text variant="small">{texts.reminder}</Text>
      <Button variant="strong" label={texts.confirm} onPress={() => router.push("/confirm-phone")} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, marginTop: spacing.md, padding: spacing.md, borderRadius: radius.tile },
});
