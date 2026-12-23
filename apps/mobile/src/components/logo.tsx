import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { Text } from "./text";

/** The website's mark and name; the same drawing is in the app icon */
export function Logo() {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Baito.az" style={styles.logo}>
      <Svg width={30} height={30} viewBox="0 0 32 32">
        <Rect width={32} height={32} rx={9} fill="#173B65" />
        <Path d="M10.5 7.5v17" stroke="#FFFFFF" strokeWidth={3.6} strokeLinecap="round" />
        <Circle cx={16.6} cy={18.6} r={5.9} fill="none" stroke="#FFFFFF" strokeWidth={3.6} />
        <Circle cx={23.4} cy={8.4} r={2.7} fill="#6EA3F7" />
      </Svg>
      <Text variant="title" maxFontSizeMultiplier={1.2}>
        Baito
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
