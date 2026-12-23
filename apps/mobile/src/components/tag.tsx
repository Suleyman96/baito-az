import { spacing, type ColorName } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import { useTheme } from "@/theme/theme";

import { Text } from "./text";

type TagProps = { label: string; background?: ColorName; text?: ColorName };

/** A short state on a coloured ground: "Göndərildi", "Elan bağlanıb" */
export function Tag({ label, background = "statusViewedBackground", text = "statusViewedText" }: TagProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tag, { backgroundColor: colors[background] }]}>
      <Text variant="small" weight="700" color={text}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: spacing.xxs, borderRadius: spacing.xs },
});
