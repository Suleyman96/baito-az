import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { useTheme } from "@/theme/theme";

import { Button } from "./button";
import { Icon } from "./icon";
import type { IconName } from "./icon-paths";
import { Text } from "./text";

type EmptyStateProps = {
  icon: IconName;
  title: string;
  text?: string;
  action?: { label: string; onPress: () => void };
};

export function EmptyState({ icon, title, text, action }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <Icon name={icon} size={44} color={colors.textLink} strokeWidth={1.5} />
      <Text variant="title" weight="700" accessibilityRole="header" style={styles.centered}>
        {title}
      </Text>
      {text && (
        <Text color="textSecondary" style={styles.centered}>
          {text}
        </Text>
      )}
      {action && (
        <View style={styles.action}>
          <Button variant="strong" label={action.label} onPress={action.onPress} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    gap: spacing.sm,
    paddingTop: 72,
    paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.sm,
  },
  centered: { textAlign: "center" },
  action: { marginTop: spacing.xs },
});
