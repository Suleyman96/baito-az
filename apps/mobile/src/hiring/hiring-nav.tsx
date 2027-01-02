import { size, spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { CountBadge } from "@/components/count-badge";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { useMe } from "@/me/queries";
import { useTheme } from "@/theme/theme";

export type HiringPart = "applications" | "workers";

/** The two parts of the hiring tab */
export function HiringNav({ part, onChange }: { part: HiringPart; onChange: (part: HiringPart) => void }) {
  const { hiring: texts } = useStrings();
  const { colors } = useTheme();
  const news = { applications: useMe().data?.newApplications ?? 0, workers: 0 };
  return (
    <View accessibilityRole="tablist" style={[styles.nav, { borderBottomColor: colors.borderSubtle }]}>
      {(["applications", "workers"] as const).map((each) => {
        const selected = each === part;
        return (
          <Pressable
            key={each}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            aria-selected={selected}
            accessibilityLabel={
              news[each] ? `${texts[each]}. ${fill(texts.newCount, { count: news[each] })}` : texts[each]
            }
            onPress={() => onChange(each)}
            style={({ pressed }) => [
              styles.part,
              { borderBottomColor: selected ? colors.actionPrimary : "transparent" },
              pressed && styles.pressed,
            ]}
          >
            <Text
              variant="label"
              weight={selected ? "700" : "500"}
              color={selected ? "textPrimary" : "textSecondary"}
              style={styles.label}
            >
              {texts[each]}
            </Text>
            <CountBadge count={news[each]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row", marginTop: spacing.md, borderBottomWidth: 1 },
  part: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    minHeight: size.touchTarget,
    paddingVertical: spacing.xs,
    marginBottom: -1,
    borderBottomWidth: 3,
  },
  label: { flexShrink: 1, textAlign: "center" },
  pressed: { opacity: 0.6 },
});
