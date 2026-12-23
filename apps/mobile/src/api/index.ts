import { getLocales } from "expo-localization";

import { endSession, getToken } from "@/auth/session";
import { pickLanguage } from "@/i18n";

import { createApiClient } from "./client";
import { apiUrl } from "./config";
import { mockAnswer } from "./mock";
import { requireUpdate } from "./update-required";

export const api = createApiClient({
  baseUrl: apiUrl,
  getToken,
  getLanguage: () => pickLanguage(getLocales().map((locale) => locale.languageCode)),
  onSessionEnded: endSession,
  onUpdateRequired: requireUpdate,
  mockAnswer,
});
