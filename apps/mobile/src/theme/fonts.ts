import { Manrope_500Medium } from "@expo-google-fonts/manrope/500Medium";
import { Manrope_600SemiBold } from "@expo-google-fonts/manrope/600SemiBold";
import { Manrope_700Bold } from "@expo-google-fonts/manrope/700Bold";
import { Manrope_800ExtraBold } from "@expo-google-fonts/manrope/800ExtraBold";
import { Platform } from "react-native";

export const fontFiles = {
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
};

export type FontWeight = "500" | "600" | "700" | "800";

/** Each weight is its own family: Android cannot pick a weight inside a family loaded at runtime */
export const fontByWeight: Record<FontWeight, keyof typeof fontFiles> = {
  "500": "Manrope_500Medium",
  "600": "Manrope_600SemiBold",
  "700": "Manrope_700Bold",
  "800": "Manrope_800ExtraBold",
};

/** The phone's own font, which has a real bold for the signs Manrope lacks */
export const systemFont = Platform.select({ ios: "System", android: "sans-serif", default: "system-ui" });
