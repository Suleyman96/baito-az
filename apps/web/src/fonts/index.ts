import { Manrope } from "next/font/google";
import localFont from "next/font/local";

// latin-ext covers ə, ğ, ş and ı
const manrope = Manrope({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-manrope" });

/*
 * Manrope has no Ə, ₼, ← or →. This 1 KB file holds just those four, cut from Plus Jakarta Sans, which
 * is drawn much like it (license in plus-jakarta-sans-OFL.txt). It comes first in the font list, limited
 * to these characters, because the Arial fallback that next/font adds would otherwise draw them.
 */
const azerbaijani = localFont({
  src: "./plus-jakarta-sans-azerbaijani.woff2",
  weight: "400 800",
  variable: "--font-azerbaijani",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+018F, U+20BC, U+2190, U+2192" }],
});

/** Class names for <html>: they define the font variables used in globals.css */
export const fontVariables = `${manrope.variable} ${azerbaijani.variable}`;
