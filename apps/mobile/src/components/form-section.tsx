import { spacing } from "@baito/tokens";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { Text } from "./text";

export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ section: { marginTop: spacing.xxl } });
