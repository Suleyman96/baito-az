import { radius, size, spacing } from "@baito/tokens";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { errorText } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { BottomSheet } from "./bottom-sheet";
import { IconButton } from "./icon-button";
import { Text } from "./text";

// What lies over the map of jobs and over the map of workers

/** Lifts a control off the map */
export const raisedStyle = { boxShadow: "0 3px 12px rgba(11, 27, 51, 0.18)" };

type MapNoticeProps = {
  error: Error | null;
  loading: boolean;
  /** What to do next */
  action?: { label: string; onPress: () => void };
  /** What to know about the pins */
  text?: string;
  onRetry: () => void;
};

/** One line about the search under the filters: what to do next, or what is wrong */
export function MapNotice({ error, loading, action, text, onRetry }: MapNoticeProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  const online = useIsOnline();

  if (loading && online) {
    return (
      <View style={[styles.notice, raisedStyle, { backgroundColor: colors.surface }]}>
        <ActivityIndicator accessibilityLabel={strings.errors.loading} color={colors.actionPrimary} />
      </View>
    );
  }
  if (action && online) return <NoticeButton {...action} />;
  if (error && online) return <NoticeButton label={`${errorText(error, strings)} ${strings.errors.retry}`} onPress={onRetry} />;

  const shown = online ? text : strings.errors.offlineTitle;
  if (!shown) return null;
  return (
    <View accessibilityLiveRegion="polite" style={[styles.notice, raisedStyle, { backgroundColor: colors.surface }]}>
      <Text variant="small" weight="600" maxFontSizeMultiplier={1.4} style={styles.noticeText}>
        {shown}
      </Text>
    </View>
  );
}

function NoticeButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.notice, raisedStyle, { backgroundColor: colors.surface }, pressed && styles.pressed]}
    >
      <Text variant="label" color="textLink" maxFontSizeMultiplier={1.4} style={styles.noticeText}>
        {label}
      </Text>
    </Pressable>
  );
}

export function LocateButton({ label, busy, onPress }: { label: string; busy: boolean; onPress: () => void }) {
  const { map } = useStrings();
  const { colors } = useTheme();
  return (
    <View style={[styles.locate, raisedStyle, { backgroundColor: colors.surface }]}>
      {busy ? (
        <ActivityIndicator accessibilityLabel={map.finding} color={colors.actionPrimary} />
      ) : (
        <IconButton icon="locate" label={label} color={colors.textPrimary} onPress={onPress} />
      )}
    </View>
  );
}

type SamePlaceSheetProps<Pin> = {
  title: string;
  pins: Pin[] | null;
  renderPin: (pin: Pin) => ReactNode;
  onPick: (pin: Pin) => void;
  onClose: () => void;
};

/** Pins of one village have the same point on the map, so they are chosen from a list */
export function SamePlaceSheet<Pin extends { id: string }>({ title, pins, renderPin, onPick, onClose }: SamePlaceSheetProps<Pin>) {
  const { filters } = useStrings();
  const { colors } = useTheme();
  return (
    <BottomSheet visible={pins !== null} onClose={onClose} title={title} closeLabel={filters.close}>
      <ScrollView contentContainerStyle={styles.samePlace}>
        {pins?.map((pin) => (
          <Pressable
            key={pin.id}
            accessibilityRole="button"
            onPress={() => onPick(pin)}
            style={({ pressed }) => [styles.samePlaceRow, { borderBottomColor: colors.borderSubtle }, pressed && styles.pressed]}
          >
            {renderPin(pin)}
          </Pressable>
        ))}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  notice: {
    alignSelf: "center",
    maxWidth: "90%",
    minHeight: size.touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sheet,
  },
  noticeText: { textAlign: "center" },
  locate: {
    alignSelf: "flex-end",
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  samePlace: { paddingHorizontal: spacing.lg },
  samePlaceRow: {
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
});
