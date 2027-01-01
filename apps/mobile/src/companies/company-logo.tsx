import type { ApiImage } from "@baito/contracts";
import { radius } from "@baito/tokens";
import { Image, StyleSheet } from "react-native";

import { Avatar } from "@/me/avatar";
import { useTheme } from "@/theme/theme";

/** A logo keeps its corners, a person's photo is round. Without a picture: the first letters of the name */
export function CompanyLogo({ name, logo, size }: { name: string; logo: ApiImage | null; size: number }) {
  const { colors } = useTheme();
  if (!logo) return <Avatar name={name} size={size} />;
  return (
    <Image
      source={{ uri: logo.url }}
      style={[styles.logo, { width: size, height: size, backgroundColor: colors.surfaceMuted }]}
    />
  );
}

const styles = StyleSheet.create({ logo: { borderRadius: radius.control } });
