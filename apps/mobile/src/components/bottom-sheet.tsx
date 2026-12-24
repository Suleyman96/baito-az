import { radius, spacing } from "@baito/tokens";
import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/theme/theme";

import { IconButton } from "./icon-button";
import { Text } from "./text";

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** For screen readers, of the button in the corner. A tap on the dark area around the sheet closes it too */
  closeLabel: string;
  /** Next to the title */
  headerAction?: ReactNode;
  /** Stays in place under the scrolling content */
  footer?: ReactNode;
  children: ReactNode;
};

const slideDistance = 480;

/** Content over the lower part of the screen. It scrolls nothing itself */
export function BottomSheet({ visible, onClose, title, closeLabel, headerAction, footer, children }: BottomSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [offset] = useState(() => new Animated.Value(slideDistance));

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    offset.setValue(slideDistance);
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (cancelled) return;
        if (reduced) offset.setValue(0);
        else Animated.timing(offset, { toValue: 0, duration: 220, useNativeDriver: Platform.OS !== "web" }).start();
      });
    return () => {
      cancelled = true;
    };
  }, [visible, offset]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.page}>
        <Pressable
          accessible={false}
          focusable={false}
          aria-hidden
          tabIndex={-1}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
        />
        <Animated.View
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[
            styles.sheet,
            { backgroundColor: colors.background, marginTop: insets.top + spacing.xl, transform: [{ translateY: offset }] },
            !footer && { paddingBottom: Math.max(insets.bottom, spacing.lg) },
          ]}
        >
          <View style={styles.header}>
            <Text variant="heading" accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <View style={styles.headerActions}>
              {headerAction}
              <IconButton icon="close" label={closeLabel} color={colors.textPrimary} onPress={onClose} />
            </View>
          </View>
          <View style={styles.content}>{children}</View>
          {footer && (
            <View
              style={[
                styles.footer,
                { borderTopColor: colors.borderSubtle, paddingBottom: Math.max(insets.bottom, spacing.lg) },
              ]}
            >
              {footer}
            </View>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    flexShrink: 1,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    minHeight: 60,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  title: { flexShrink: 1 },
  // The cross, not its touch area, lines up with the page margin
  headerActions: { flexDirection: "row", alignItems: "center", gap: spacing.xs, marginRight: -11 },
  content: { flexShrink: 1 },
  footer: { paddingTop: spacing.sm, paddingHorizontal: spacing.lg, borderTopWidth: 1 },
});
