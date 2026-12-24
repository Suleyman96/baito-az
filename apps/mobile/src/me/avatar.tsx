import type { ApiImage } from "@baito/contracts";
import { radius } from "@baito/tokens";
import { Image, StyleSheet, View } from "react-native";

import { Text } from "@/components/text";
import { useTheme } from "@/theme/theme";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0] ?? "")
    .join("")
    .toUpperCase();

/** The user's photo, or their initials. Their name is always next to it, so screen readers skip it */
export function Avatar({ name, image, size = 68 }: { name: string; image?: ApiImage | null; size?: number }) {
  const { colors } = useTheme();
  const round = { width: size, height: size, borderRadius: radius.full };
  return (
    <View style={[styles.avatar, round, { backgroundColor: colors.statusNewBackground }]}>
      {image ? (
        <Image source={{ uri: image.url }} style={round} />
      ) : (
        <Text variant="title" color="statusNewText" maxFontSizeMultiplier={1.2} aria-hidden>
          {initials(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: "center", justifyContent: "center" },
});
