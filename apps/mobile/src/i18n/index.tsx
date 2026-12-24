import { useLocales } from "expo-localization";
import { createContext, use, type ReactNode } from "react";

import { az, type Strings } from "./az";
import { en } from "./en";
import { ja } from "./ja";
import { ru } from "./ru";

export type { Strings };

export const dictionaries = { az, en, ja, ru };
export type Language = keyof typeof dictionaries;

const defaultLanguage: Language = "az";

function isLanguage(code: string | null): code is Language {
  return code !== null && Object.hasOwn(dictionaries, code);
}

/** The first of the phone's languages that the app has, in the user's order of preference */
export function pickLanguage(phoneLanguages: (string | null)[]): Language {
  return phoneLanguages.find(isLanguage) ?? defaultLanguage;
}

const LanguageContext = createContext<Language>(defaultLanguage);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const language = pickLanguage(useLocales().map((locale) => locale.languageCode));
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export function useLanguage(): Language {
  return use(LanguageContext);
}

export function useStrings(): Strings {
  return dictionaries[useLanguage()];
}

/** Puts values into a text's {placeholders} */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder));
}
