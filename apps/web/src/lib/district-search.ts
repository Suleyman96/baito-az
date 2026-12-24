import { DISTRICT_SLUGS } from "@/config/site";
import { locales } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { districtName } from "@/lib/format";

// "ŞƏKİ", "Şəki" and "seki" all become "seki": people often type without Azerbaijani letters
const fold = (text: string) =>
  text.toLocaleLowerCase("az").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i").replaceAll("ə", "e");

/** Cities and districts whose name in the page's language, or slug, starts with the search text. */
export function matchingDistricts(query: string | undefined, dict: Pick<Dictionary, "districts">) {
  const start = fold(query?.trim() ?? "");
  if (start.length < 2) return [];
  return DISTRICT_SLUGS.filter((slug) => [districtName(dict, slug), slug].some((name) => fold(name).startsWith(start)));
}

/** The same in every language of the site, so a search finds the same jobs on each page and in the app. */
export const districtsNamed = (query: string) => [...new Set(locales.flatMap((lang) => matchingDistricts(query, getDictionary(lang))))];
