import { roundPosition, type UserPosition } from "@baito/contracts";
import * as Location from "expo-location";

import { createStore, useStore } from "@/storage/store";

/**
 * Where the user is, rounded to about 100 m as soon as the phone tells it. It lives only here, in memory: it is
 * never written to the phone's storage or a log, and leaves the phone only in the X-Position header (src/api).
 */
const position = createStore<UserPosition | null>(null);
let foundAt = 0;

export const useUserPosition = () => useStore(position);
export const getUserPosition = position.get;

/** ask: the system still shows its question. refused: only the phone's settings can change it */
export type Permission = "granted" | "ask" | "refused";

const toPermission = ({ granted, canAskAgain }: Location.LocationPermissionResponse): Permission =>
  granted ? "granted" : canAskAgain ? "ask" : "refused";

export const readPermission = async () => toPermission(await Location.getForegroundPermissionsAsync());

/** Shows the system's question. Only after a screen has said why, and only when the user wanted something that needs it */
export const requestPermission = async () => toPermission(await Location.requestForegroundPermissionsAsync());

const minute = 60_000;
const longestWaitMs = 12_000;

const giveUpAfter = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/** With permission: finds the user. null when the phone cannot tell, for example with its location switched off */
export async function findPosition(): Promise<UserPosition | null> {
  try {
    const recent = await Location.getLastKnownPositionAsync({ maxAge: 5 * minute, requiredAccuracy: 500 });
    const found =
      recent ??
      (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        giveUpAfter(longestWaitMs),
      ]));
    if (!found) return null;
    setPosition(roundPosition(found.coords));
    return position.get();
  } catch {
    return null;
  }
}

function setPosition(next: UserPosition) {
  foundAt = Date.now();
  const current = position.get();
  // The same rounded point keeps the lists as they are
  if (current?.latitude === next.latitude && current.longitude === next.longitude) return;
  position.set(next);
}

/** Without asking anything: follows a permission the user gave before, or took back in the phone's settings */
export async function refreshPosition(): Promise<void> {
  const permission = await readPermission().catch(() => "refused" as const);
  if (permission !== "granted") return forgetPosition();
  if (!position.get() || Date.now() - foundAt > 5 * minute) await findPosition();
}

export function forgetPosition() {
  foundAt = 0;
  if (position.get()) position.set(null);
}
