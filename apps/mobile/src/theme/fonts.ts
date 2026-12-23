/** Manrope with the Ə and ₼ it lacks, made by scripts/build-fonts.py */
export const fontFiles = {
  Manrope_500Medium: require("../../assets/fonts/Manrope_500Medium.ttf"),
  Manrope_600SemiBold: require("../../assets/fonts/Manrope_600SemiBold.ttf"),
  Manrope_700Bold: require("../../assets/fonts/Manrope_700Bold.ttf"),
  Manrope_800ExtraBold: require("../../assets/fonts/Manrope_800ExtraBold.ttf"),
};

export type FontWeight = "500" | "600" | "700" | "800";

/** Each weight is its own family: Android cannot pick a weight inside a family loaded at runtime */
export const fontByWeight: Record<FontWeight, keyof typeof fontFiles> = {
  "500": "Manrope_500Medium",
  "600": "Manrope_600SemiBold",
  "700": "Manrope_700Bold",
  "800": "Manrope_800ExtraBold",
};
