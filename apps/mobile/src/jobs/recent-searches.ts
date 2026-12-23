import { z } from "zod";

import { createSavedValue } from "@/storage/saved-value";

const maxRecentSearches = 8;

/** The texts the user searched for on this phone, newest first. They never leave it */
export const recentSearches = createSavedValue("baito.recentSearches", z.array(z.string()), []);

const fold = (text: string) => text.replace(/[İIı]/g, "i").toLowerCase();

export function rememberSearch(text: string) {
  const search = text.trim();
  if (search.length < 2) return;
  const others = recentSearches.get().filter((earlier) => fold(earlier) !== fold(search));
  recentSearches.set([search, ...others].slice(0, maxRecentSearches));
}

export const forgetSearch = (search: string) =>
  recentSearches.set(recentSearches.get().filter((earlier) => earlier !== search));
