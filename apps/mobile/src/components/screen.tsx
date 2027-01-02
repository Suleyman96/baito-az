import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import type { ReactElement, ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, View, type RefreshControlProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { IconButton } from "./icon-button";
import { ErrorsProvider, useErrors } from "./reveal-error";
import { Text } from "./text";
import { useFieldAboveKeyboard } from "./use-field-above-keyboard";

type ScreenProps = {
  title?: string;
  /** Shows a back button above the title */
  back?: boolean;
  /** Pull to refresh */
  refreshControl?: ReactElement<RefreshControlProps>;
  children: ReactNode;
};

/** A link can open a screen first, with nothing to go back to */
export function useGoBack() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace("/"));
}

/** A scrolling page under the status bar, with the design's side margins */
export function Screen({ title, back = false, refreshControl, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const strings = useStrings();
  const goBack = useGoBack();
  const { colors } = useTheme();
  const { onFocus, offset, ...scrolling } = useFieldAboveKeyboard(insets.top);
  const errors = useErrors(scrolling.ref, offset, insets.top);
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.page, { backgroundColor: colors.background }]}>
      <ScrollView
        {...scrolling}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.xxl },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={refreshControl}
      >
        <View style={styles.column} onFocus={onFocus}>
          {back && (
            <View style={styles.back}>
              <IconButton icon="back" label={strings.back} color={colors.textPrimary} onPress={goBack} />
            </View>
          )}
          {title && (
            <Text variant="heading" accessibilityRole="header" style={screenTitleStyle}>
              {title}
            </Text>
          )}
          <ErrorsProvider value={errors}>{children}</ErrorsProvider>
        </View>
      </ScrollView>
      {/* What scrolls up must not run through the phone's clock */}
      <View pointerEvents="none" style={[styles.statusBar, { height: insets.top, backgroundColor: colors.background }]} />
    </KeyboardAvoidingView>
  );
}

// The line has room for the dot of "İ"
export const screenTitleStyle = { fontSize: 32, lineHeight: 42, marginTop: spacing.sm };

const styles = StyleSheet.create({
  page: { flex: 1 },
  statusBar: { position: "absolute", top: 0, left: 0, right: 0 },
  content: { flexGrow: 1, alignItems: "center" },
  // Keeps lines readable on tablets and phones held sideways
  column: { flex: 1, width: "100%", maxWidth: 640, paddingHorizontal: spacing.lg },
  // The arrow, not its touch area, lines up with the page margin
  back: { marginLeft: -12 },
});
