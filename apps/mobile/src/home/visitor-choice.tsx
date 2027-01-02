import { radius, spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";

import { useSession } from "@/auth/session";
import { visitorSide, type Side } from "@/auth/side";
import { Chip } from "@/components/chip";
import { Icon } from "@/components/icon";
import type { IconName } from "@/components/icon-paths";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { useStore } from "@/storage/store";
import { useTheme } from "@/theme/theme";

function useOptions(): { side: Side; icon: IconName; label: string; hint: string }[] {
  const { employerAuth, workers } = useStrings();
  return [
    { side: "SEEKER", icon: "search", label: employerAuth.roleSeeker, hint: workers.choice.jobsHint },
    { side: "EMPLOYER", icon: "people", label: employerAuth.roleEmployer, hint: workers.choice.workersHint },
  ];
}

/** Asks a visitor whether they look for work or for a worker. The jobs stay below it, for those who do not answer */
export function VisitorQuestion() {
  const { workers } = useStrings();
  const { colors } = useTheme();
  const isGuest = useSession().status === "guest";
  const chosen = useStore(visitorSide);
  const options = useOptions();
  if (!isGuest || chosen) return null;
  return (
    <View style={styles.question}>
      <Text variant="label" weight="600" accessibilityRole="header">
        {workers.choice.label}
      </Text>
      {options.map(({ side, icon, label, hint }) => (
        <Pressable
          key={side}
          accessibilityRole="button"
          accessibilityLabel={`${label}. ${hint}`}
          onPress={() => visitorSide.set(side)}
          style={({ pressed }) => [styles.option, { borderColor: colors.borderControl }, pressed && styles.pressed]}
        >
          <Icon name={icon} size={26} color={colors.textLink} />
          <View style={styles.texts}>
            <Text variant="bodyStrong">{label}</Text>
            <Text variant="small" color="textSecondary">
              {hint}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** The same choice once it is made: shows it, and changes it with one press */
export function VisitorSwitch() {
  const isGuest = useSession().status === "guest";
  const chosen = useStore(visitorSide);
  const options = useOptions();
  if (!isGuest || !chosen) return null;
  return (
    <View style={styles.switch}>
      {options.map(({ side, label }) => (
        <Chip key={side} label={label} selected={side === chosen} onPress={() => visitorSide.set(side)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  question: { gap: spacing.xs, marginBottom: spacing.md },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.tile,
  },
  texts: { flex: 1, gap: 2 },
  switch: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.sm },
  pressed: { opacity: 0.7 },
});
