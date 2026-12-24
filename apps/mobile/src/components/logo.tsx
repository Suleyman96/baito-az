import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { useTheme } from "@/theme/theme";

import { Text } from "./text";

/** The website's mark and name (apps/web/src/components/Logo.tsx); the same drawing is in the app icon */
export function Logo() {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Baito.az" style={styles.logo}>
      <Svg width={28} height={28} viewBox="0 0 32 32">
        <Rect width={32} height={32} rx={10} fill={colors.actionPrimary} />
        <Path d="M16 25s-6-5.6-6-10.3a6 6 0 0 1 12 0C22 19.4 16 25 16 25z" fill={colors.onActionPrimary} />
        <Circle cx={16} cy={14.6} r={2.3} fill={colors.actionPrimary} />
      </Svg>
      <Text variant="title" maxFontSizeMultiplier={1.2}>
        baito
        <Text variant="title" color="textLink" maxFontSizeMultiplier={1.2}>
          .az
        </Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  logo: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
});
