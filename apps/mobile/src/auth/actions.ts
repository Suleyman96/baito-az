import { FORM_FIELD, type AuthSession, type BodyOf } from "@baito/contracts";
import { modelName } from "expo-device";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import { savedArea } from "@/jobs/area";
import { recentSearches } from "@/jobs/recent-searches";
import { forgetPosition } from "@/location/position";

import { clearSession, startSession } from "./session";
import { visitorSide } from "./side";

/** admin: the server lets them in on the website only */
export type LoginResult = "loggedIn" | "admin";

/** The model, such as "iPhone 15": the name the owner gave the phone often contains their own name */
const deviceName = modelName;

async function open(session: AuthSession): Promise<LoginResult> {
  await startSession(session);
  // After logging out the app stays on the side they know
  visitorSide.set(getSide(session));
  return "loggedIn";
}

const getSide = ({ user }: AuthSession) => (user.role === "EMPLOYER" ? "EMPLOYER" : "SEEKER");

export async function logIn(body: Omit<BodyOf<"login">, "deviceName">): Promise<LoginResult> {
  try {
    return await open(await api("login", { body: { ...body, deviceName } }));
  } catch (error) {
    if (error instanceof ApiError && error.fields[FORM_FIELD] === "adminsUseWebsite") return "admin";
    throw error;
  }
}

export async function register(
  body: Omit<BodyOf<"register">, "deviceName">,
): Promise<LoginResult> {
  return open(await api("register", { body: { ...body, deviceName } }));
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
