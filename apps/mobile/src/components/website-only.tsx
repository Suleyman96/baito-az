import { spacing } from "@baito/tokens";
import { Linking, StyleSheet, View } from "react-native";

import { websiteUrl } from "@/api/config";
import { useLanguage, useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { Button } from "./button";
import { Icon } from "./icon";
import { Screen, useGoBack } from "./screen";
import { Text } from "./text";

/** For employers and administrators, whose screens are only on the website for now */
export function WebsiteOnly({ role }: { role: "employer" | "admin" }) {
  const { auth } = useStrings();
  const language = useLanguage();
  const { colors } = useTheme();
  const goBack = useGoBack();
  return (
    <Screen back>
      <View style={styles.content}>
        <Icon name="browser" size={44} color={colors.textLink} strokeWidth={1.5} />
        <Text variant="heading" accessibilityRole="header" style={styles.centered}>
          {auth.websiteOnlyTitle}
        </Text>
        <Text color="textSecondary" style={styles.centered}>
          {role === "admin" ? auth.websiteOnlyAdminText : auth.websiteOnlyText}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button label={auth.openWebsite} onPress={() => Linking.openURL(`${websiteUrl}/${language}/login`)} />
        <Button variant="quiet" label={auth.keepBrowsing} onPress={goBack} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: "center", gap: spacing.sm, paddingTop: spacing.section, paddingHorizontal: spacing.xs },
  centered: { textAlign: "center" },
  actions: { gap: spacing.sm, marginTop: spacing.xl },
});
