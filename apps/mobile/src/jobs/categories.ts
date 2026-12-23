import { categories, type CategoryName } from "@baito/tokens";

/** The API says "healthcare" where the design says "health". A category newer than the app looks like "other" */
export function categoryLook(slug: string): CategoryName {
  if (slug === "healthcare") return "health";
  return Object.hasOwn(categories, slug) ? (slug as CategoryName) : "other";
}

/** In the design's order */
export const categorySlugs = [
  "sales",
  "service",
  "agriculture",
  "construction",
  "education",
  "healthcare",
  "transport",
  "it",
  "office",
  "other",
] as const;
