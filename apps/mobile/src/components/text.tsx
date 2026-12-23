import { type as typeScale, type ColorName } from "@baito/tokens";
import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from "react-native";

import { useLanguage } from "@/i18n";
import { fontByWeight, type FontWeight } from "@/theme/fonts";
import { useTheme } from "@/theme/theme";

export type TextVariant = keyof typeof typeScale;

export type TextProps = NativeTextProps & {
  variant?: TextVariant;
  color?: ColorName;
  weight?: FontWeight;
};

/** Large type is already easy to read, and growing it without limit pushes the content off the screen */
const maxScale: Partial<Record<TextVariant, number>> = { hero: 1.2, display: 1.3, heading: 1.5, title: 1.6 };
/** For the rest: twice the size, as accessibility rules ask. The iPhone's largest setting is three times */
export const maxTextScale = 2;

export function useTextStyle(variant: TextVariant, weight?: FontWeight): TextStyle {
  const language = useLanguage();
  const { fontWeight, letterSpacing, ...metrics } = typeScale[variant];
  const usedWeight = weight ?? fontWeight;
  // Manrope has no Japanese letters: the phone's own font draws them, in a real bold and unsqueezed
  if (language === "ja") return { ...metrics, fontWeight: usedWeight };
  return { ...metrics, letterSpacing, fontFamily: fontByWeight[usedWeight] };
}

export function Text({ variant = "body", color = "textPrimary", weight, style, ...props }: TextProps) {
  const { colors } = useTheme();
  const textStyle = useTextStyle(variant, weight);
  return (
    <NativeText
      maxFontSizeMultiplier={maxScale[variant] ?? maxTextScale}
      style={[textStyle, { color: colors[color] }, style]}
      {...props}
    />
  );
}
