import { locales } from "@/i18n/config";

/** The pages that say why they need a login, by their address without the language: a key of dict.auth */
const REASONS = [
  { page: "/my/saved", reason: "loginForSaved" },
  { page: "/my/applications", reason: "loginForApplications" },
] as const;

/** The text for the page a login leads to; undefined for every address that is not in the list. */
export const loginReason = (next: string | undefined) =>
  REASONS.find(({ page }) => locales.some((lang) => next === `/${lang}${page}`))?.reason;
