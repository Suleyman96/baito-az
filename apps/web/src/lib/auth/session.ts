import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Viewer } from "@/server/services/result";
import { endSessionByToken, getViewerByToken, type NewSession } from "@/server/services/sessions";

// The website's side of a session: its token is in a cookie. Sessions themselves are in server/services/sessions.ts

const COOKIE_NAME = "baito_session";

/** Keeps a new session in the visitor's browser. */
export async function setSessionCookie({ token, expiresAt }: NewSession) {
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function deleteSession() {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (token) await endSessionByToken(token);
  store.delete(COOKIE_NAME);
}

/** hasEmail: false for accounts with a phone only, which cannot reset their password by email */
export type CurrentUser = Omit<Viewer, "sessionId">;

/** The logged-in user with their session, for services. Cached per request, so several callers can use it. */
export const getViewer = cache(async (): Promise<Viewer | null> => getViewerByToken((await cookies()).get(COOKIE_NAME)?.value, "WEB"));

/**
 * The logged-in user, or null. Reads the request cookie, so callers must render inside <Suspense>.
 * Without the session's id, so it is safe to pass on to components.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const viewer = await getViewer();
  if (!viewer) return null;
  const { id, name, role, avatarId, hasEmail, phone } = viewer;
  return { id, name, role, avatarId, hasEmail, phone };
});
