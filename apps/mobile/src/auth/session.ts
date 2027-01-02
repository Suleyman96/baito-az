import type { AuthSession } from "@baito/contracts";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { z } from "zod";

import { secureStorage } from "@/storage/secure-storage";
import { createStore, useStore } from "@/storage/store";

const accountSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  /** The default is for logins kept from before the app had employers */
  role: z.enum(["SEEKER", "EMPLOYER"]).default("SEEKER"),
});
const savedSessionSchema = z.object({ token: z.string(), account: accountSchema });
type SavedSession = z.output<typeof savedSessionSchema>;

/** What the app shows about the logged-in user without asking the server */
export type Account = z.output<typeof accountSchema>;

export type SessionState =
  | { status: "loading" }
  /** ended: the server closed the login, so the user should hear why they are logged out */
  | { status: "guest"; ended: boolean }
  | { status: "user"; account: Account };

const sessionKey = "baito.session";
const installedKey = "baito.installed";

const state = createStore<SessionState>({ status: "loading" });
let token: string | null = null;
let restoring: Promise<void> | null = null;

/** iOS keeps the Keychain when an app is deleted: a new installation must not start with the old login */
async function forgetEarlierInstallation() {
  if (await AsyncStorage.getItem(installedKey)) return;
  await secureStorage.remove(sessionKey);
  await AsyncStorage.setItem(installedKey, "1");
}

async function readSavedSession(): Promise<SavedSession | null> {
  try {
    await forgetEarlierInstallation();
    const text = await secureStorage.read(sessionKey);
    return text ? savedSessionSchema.parse(JSON.parse(text)) : null;
  } catch {
    // Unreadable, for example after the phone's keys changed: the user logs in again
    return null;
  }
}

/** Reads the saved login. Repeated calls share one reading */
export function restoreSession(): Promise<void> {
  restoring ??= readSavedSession().then((saved) => {
    // Someone who logged in meanwhile is not overwritten
    if (state.get().status !== "loading") return;
    token = saved?.token ?? null;
    state.set(saved ? { status: "user", account: saved.account } : { status: "guest", ended: false });
  });
  return restoring;
}

export async function getToken(): Promise<string | null> {
  await restoreSession();
  return token;
}

export async function startSession({ token: newToken, user }: AuthSession): Promise<void> {
  const account: Account = { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role === "EMPLOYER" ? "EMPLOYER" : "SEEKER" };
  token = newToken;
  state.set({ status: "user", account });
  // If the phone refuses to keep it, the login still works until the app is closed
  await secureStorage
    .write(sessionKey, JSON.stringify({ token, account } satisfies SavedSession))
    .catch(() => undefined);
}

/** The user changed their name or contacts */
export async function updateAccount({ id, name, email, phone }: Omit<Account, "role">): Promise<void> {
  const session = state.get();
  if (session.status !== "user" || session.account.id !== id || !token) return;
  const account: Account = { id, name, email, phone, role: session.account.role };
  state.set({ status: "user", account });
  await secureStorage
    .write(sessionKey, JSON.stringify({ token, account } satisfies SavedSession))
    .catch(() => undefined);
}

async function forgetSession(ended: boolean) {
  token = null;
  state.set({ status: "guest", ended });
  await secureStorage.remove(sessionKey).catch(() => undefined);
}

/** The user logged out */
export const clearSession = () => forgetSession(false);

/** The server refused `refusedToken`. A login made after that request was sent is kept */
export async function endSession(refusedToken: string): Promise<void> {
  if (refusedToken === token) await forgetSession(true);
}

export const onSessionChange = state.subscribe;
export const getSession = state.get;
export const useSession = () => useStore(state);

/** For tests: as if the app had just been started */
export function restartSession() {
  token = null;
  restoring = null;
  state.set({ status: "loading" });
}
