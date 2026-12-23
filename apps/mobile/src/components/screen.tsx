import { spacing } from "@baito/tokens";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/theme/theme";

import { Text } from "./text";

type ScreenProps = {
  title?: string;
  children: ReactNode;
};

/** A scrolling page under the status bar, with the design's side margins */
export function Screen({ title, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <View style={styles.column}>
        {title && (
          <Text variant="heading" accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
        )}
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: "center", paddingBottom: spacing.xxl },
  // Keeps lines readable on tablets and phones held sideways
  column: { flex: 1, width: "100%", maxWidth: 640, paddingHorizontal: spacing.lg },
  title: { fontSize: 32, lineHeight: 38, marginTop: spacing.md },
});
