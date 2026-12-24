import { radius, spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

function Block({ width, height, rounding = 6 }: { width: number | `${number}%`; height: number; rounding?: number }) {
  const { colors } = useTheme();
  return <View style={{ width, height, borderRadius: rounding, backgroundColor: colors.surfaceMuted }} />;
}

/** The shape of job rows while they load */
export function JobRowPlaceholders({ count }: { count: number }) {
  const { errors } = useStrings();
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={errors.loading}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.row, { borderBottomColor: colors.borderSubtle }]}>
          <Block width={48} height={54} rounding={radius.control} />
          <View style={styles.lines}>
            <Block width="80%" height={17} />
            <Block width="60%" height={14} />
            <Block width="35%" height={14} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** The shape of the sideways list of job cards while it loads */
export function JobCardPlaceholders() {
  const { errors } = useStrings();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={errors.loading} style={styles.cards}>
      <Block width={262} height={208} rounding={radius.card} />
      <Block width={262} height={208} rounding={radius.card} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 14, paddingVertical: spacing.md, borderBottomWidth: 1 },
  lines: { flex: 1, gap: spacing.xs },
  cards: { flexDirection: "row", gap: 10 },
});
