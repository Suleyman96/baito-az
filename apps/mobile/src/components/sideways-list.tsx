import { spacing } from "@baito/tokens";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";

/** Scrolls to the edges of the screen, past the page margins */
export function SidewaysList({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.list}
      contentContainerStyle={styles.content}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, marginHorizontal: -spacing.lg, marginTop: spacing.sm },
  content: { gap: 10, paddingHorizontal: spacing.lg },
});
