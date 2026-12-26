import "server-only";
import type { Metadata } from "next";
import { locales } from "@/i18n/config";
import { getLocale } from "@/i18n/dictionaries";

/**
 * For the metadata of a public page: its one official address (the site also answers on the host's own address,
 * and lists take filters) and the same page in the other languages. `path` comes after the language, "" is the home page.
 */
export async function pageAddress(path: string): Promise<NonNullable<Metadata["alternates"]>> {
  const languages = Object.fromEntries(locales.map((lang) => [lang, `/${lang}${path}`]));
  return { canonical: languages[await getLocale()], languages };
}
