import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/theme/theme";

/** Above a page that scrolls: what goes up must not run through the phone's clock */
export function StatusBarCover() {
  const { top } = useSafeAreaInsets();
  const { colors } = useTheme();
  return <View pointerEvents="none" style={[styles.cover, { height: top, backgroundColor: colors.background }]} />;
}

const styles = StyleSheet.create({
  cover: { position: "absolute", top: 0, left: 0, right: 0 },
});
