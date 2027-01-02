import { getLocales, useLocales, type Locale } from "expo-localization";
import { createContext, use, type ReactNode } from "react";
import { z } from "zod";

import { createSavedValue } from "@/storage/saved-value";
import { useStore } from "@/storage/store";

import { az } from "./az";
import { employerAuth } from "./employer/auth";
import { company } from "./employer/company";
import { hiring } from "./employer/hiring";
import { ownJobs } from "./employer/own-jobs";
import { employerTabs } from "./employer/tabs";
import { workers } from "./employer/workers";
import { en } from "./en";
import { ja } from "./ja";
import { ru } from "./ru";

const common = { az, en, ja, ru };
export type Language = keyof typeof common;

/** The employers' texts are in files of their own, one for each part of the app */
const withEmployer = (language: Language) => ({
  ...common[language],
  employerAuth: employerAuth[language],
  employerTabs: employerTabs[language],
  ownJobs: ownJobs[language],
  // What the server says about the employers' forms, for fieldErrorText
  fieldErrors: { ...common[language].fieldErrors, ...ownJobs[language].errors, ...company[language].errors, ...hiring[language].errors },
  workers: workers[language],
  hiring: hiring[language],
  company: company[language],
});
export type Strings = ReturnType<typeof withEmployer>;

export const dictionaries: Record<Language, Strings> = { az: withEmployer("az"), en: withEmployer("en"), ja: withEmployer("ja"), ru: withEmployer("ru") };

/** Each language is named in itself, so that people can find their own */
export const languageNames: Record<Language, string> = { az: "Azərbaycanca", en: "English", ja: "日本語", ru: "Русский" };

const defaultLanguage: Language = "az";

function isLanguage(code: string | null): code is Language {
  return code !== null && Object.hasOwn(dictionaries, code);
}

/** The first of the phone's languages that the app has, in the user's order of preference */
export function pickLanguage(phoneLanguages: (string | null)[]): Language {
  return phoneLanguages.find(isLanguage) ?? defaultLanguage;
}

/** The language the user picked in the app; null to follow the phone */
export const chosenLanguage = createSavedValue<Language | null>("baito.language", z.enum(["az", "en", "ja", "ru"]).nullable(), null);

const phoneLanguage = (locales: Locale[]) => pickLanguage(locales.map((locale) => locale.languageCode));

export const usePhoneLanguage = (): Language => phoneLanguage(useLocales());

/** Outside React */
export const getLanguage = (): Language => chosenLanguage.get() ?? phoneLanguage(getLocales());

const LanguageContext = createContext<Language>(defaultLanguage);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const ofPhone = usePhoneLanguage();
  const language = useStore(chosenLanguage) ?? ofPhone;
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
