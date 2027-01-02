import { endSession, getToken } from "@/auth/session";
import { getLanguage } from "@/i18n";

import { createApiClient } from "./client";
import { apiUrl } from "./config";
import { requireUpdate } from "./update-required";

export const api = createApiClient({
  baseUrl: apiUrl,
  getToken,
  getLanguage,
  onSessionEnded: endSession,
  onUpdateRequired: requireUpdate,
});
