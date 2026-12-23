import { radius, spacing } from "@baito/tokens";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { checkConnection, useIsOnline } from "@/api/query-client";
import { errorText } from "@/api/errors";
import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { EmptyState } from "./empty-state";
import { Icon } from "./icon";
import { Text } from "./text";

type LoadProblemProps = {
  /** null while there is no internet and nothing was asked yet */
  error: Error | null;
  /** Still being loaded, so there is no problem yet */
  loading?: boolean;
  onRetry: () => unknown;
};

/** In place of content that could not be loaded */
export function LoadProblem({ error, loading = false, onRetry }: LoadProblemProps) {
  const strings = useStrings();
  const { errors } = strings;
  const { colors } = useTheme();
  const online = useIsOnline();

  async function retry() {
    await checkConnection();
    onRetry();
  }

  if (loading) {
    return (
      <ActivityIndicator accessibilityLabel={errors.loading} color={colors.actionPrimary} style={styles.loading} />
    );
  }
  return (
    <EmptyState
      icon={online ? "alert" : "offline"}
      title={online ? errors.title : errors.offlineTitle}
      text={online ? errorText(error, strings) : errors.offlineText}
      action={{ label: errors.retry, onPress: retry }}
    />
  );
}

/** Above content that was loaded before the internet went away */
export function OfflineNotice() {
  const { discover } = useStrings();
  const { colors } = useTheme();
  if (useIsOnline()) return null;
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: colors.statusReviewBackground }]}>
      <Icon name="offline" size={20} color={colors.statusReviewText} strokeWidth={2} />
      <Text variant="small" weight="600" color="statusReviewText" style={styles.text}>
        {discover.offline}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
  },
  text: { flex: 1 },
  loading: { paddingVertical: 72 },
});
