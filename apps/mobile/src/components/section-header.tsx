import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { Button } from "./button";
import { Text } from "./text";

type SectionHeaderProps = {
  title: string;
  action?: { label: string; onPress: () => void };
};

export function SectionHeader({ title, action }: SectionHeaderProps) {
  return (
    <View style={styles.header}>
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {action && (
        <Button
          variant="link"
          label={action.label}
          // "All" says nothing on its own to someone moving from button to button
          accessibilityLabel={`${title}: ${action.label}`}
          onPress={action.onPress}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: spacing.xl,
    marginBottom: 6,
  },
  title: { flexShrink: 1 },
});
