import { StyleSheet, View } from "react-native";

import { fill } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { CountBadge } from "./count-badge";
import { IconButton } from "./icon-button";
import type { IconName } from "./icon-paths";

type CountButtonProps = {
  icon: IconName;
  title: string;
  count: number;
  /** Says the number to screen readers */
  countLabel: string;
  onPress: () => void;
};

/** An icon that shows how much is new behind it */
export function CountButton({ icon, title, count, countLabel, onPress }: CountButtonProps) {
  const { colors } = useTheme();
  return (
    <View>
      <IconButton
        icon={icon}
        label={count > 0 ? `${title}. ${fill(countLabel, { count })}` : title}
        color={colors.textPrimary}
        onPress={onPress}
      />
      <View style={styles.badge} pointerEvents="none">
        <CountBadge count={count} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ badge: { position: "absolute", top: 1, right: 0 } });
