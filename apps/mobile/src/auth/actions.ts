import type { AuthSession, BodyOf } from "@baito/contracts";
import { modelName } from "expo-device";

import { api } from "@/api";
import { savedArea } from "@/jobs/area";
import { recentSearches } from "@/jobs/recent-searches";
import { forgetPosition } from "@/location/position";

import { clearSession, startSession } from "./session";

/** websiteOnly: an employer's or administrator's account, which this version of the app has no screens for */
export type LoginResult = "loggedIn" | "websiteOnly";

/** The model, such as "iPhone 15": the name the owner gave the phone often contains their own name */
const deviceName = modelName;

async function open(session: AuthSession): Promise<LoginResult> {
  if (session.user.role === "SEEKER") {
    await startSession(session);
    return "loggedIn";
  }
  // The login is not kept, so it should not stay in the user's device list either
  await api("logout", { token: session.token }).catch(() => undefined);
  return "websiteOnly";
}

export async function logIn(body: Omit<BodyOf<"login">, "deviceName">): Promise<LoginResult> {
  return open(await api("login", { body: { ...body, deviceName } }));
}

export async function register(
  body: Omit<BodyOf<"register">, "deviceName" | "role" | "companyName">,
): Promise<LoginResult> {
  return open(await api("register", { body: { ...body, role: "SEEKER", deviceName } }));
}

/** Always logs out on this phone. The server may not hear of it without internet, but its token is gone */
export async function logOut(): Promise<void> {
  await api("logout").catch(() => undefined);
  await clearSession();
  recentSearches.set([]);
}

/**
 * Deletes the account on the server, then everything the phone has kept about this person. Push messages stop with
 * the login (src/push)
 */
export async function deleteAccount(body: BodyOf<"deleteMe">, onDeleted: () => void): Promise<void> {
  await api("deleteMe", { body });
  // Before the login ends, so that no screen asks someone to log in again who has just left
  onDeleted();
  await clearSession();
  recentSearches.set([]);
  savedArea.set(null);
  forgetPosition();
}
