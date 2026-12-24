import type { Locale } from "@baito/contracts";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

import { api } from "@/api";
import { appPlatform } from "@/api/config";
import { getSession } from "@/auth/session";
import { createStore } from "@/storage/store";

/**
 * Push messages need a project at Expo, whose id comes with the app's configuration (see README). Without one, in a
 * browser and in Expo Go nothing here does anything: no question, no request, and the native module is not even loaded.
 */
function readProjectId(): string | null {
  if (Platform.OS === "web" || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  return Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId ?? null;
}

export const isPushAvailable = () => readProjectId() !== null;

/** Loaded only when it is needed, because loading it alone already complains in Expo Go */
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const loadNotifications = (): typeof import("expo-notifications") => require("expo-notifications");

/** ask: the system still shows its question. refused: only the phone's settings can change it */
export type PushPermission = "unknown" | "granted" | "ask" | "refused";
export const pushPermission = createStore<PushPermission>("unknown");

const channel = "default";
/** The token the server has for this login, with the user and the language of the messages. Only in memory */
let registered: string | null = null;
/** Registering and leaving must not overtake each other when someone logs out and in quickly */
let queue: Promise<void> = Promise.resolve();

/** Push messages are an extra: when something about them fails, the list of notifications still has everything */
function enqueue(task: () => Promise<void>): Promise<void> {
  queue = queue.then(task).catch(() => undefined);
  return queue;
}

async function readPermission(): Promise<PushPermission> {
  const { granted, canAskAgain } = await loadNotifications().getPermissionsAsync();
  const permission = granted ? "granted" : canAskAgain ? "ask" : "refused";
  pushPermission.set(permission);
  return permission;
}

async function register(language: Locale) {
  const projectId = readProjectId();
  if (!projectId || getSession().status !== "user" || (await readPermission()) !== "granted") return;
  const notifications = loadNotifications();
  const { data: token } = await notifications.getExpoPushTokenAsync({ projectId });
  // The user may have logged out meanwhile
  const session = getSession();
  if (session.status !== "user") return;
  const registration = `${session.account.id} ${language} ${token}`;
  if (registration === registered) return;
  await api("setPushToken", {
    body: { token, platform: appPlatform === "android" ? "ANDROID" : "IOS", locale: language },
  });
  registered = registration;
}

/** Tells the server where to send this login's messages. Asks the user nothing: without permission nothing is sent */
export const registerForPush = (language: Locale) => enqueue(() => register(language));

/** Shows the system's question. Only after the app has said why */
export async function askForPush(language: Locale, channelName: string): Promise<void> {
  await enqueue(async () => {
    const notifications = loadNotifications();
    // Android asks only for apps that have a channel
    if (Platform.OS === "android") {
      await notifications.setNotificationChannelAsync(channel, {
        name: channelName,
        importance: notifications.AndroidImportance.DEFAULT,
      });
    }
    await notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
    await readPermission();
  });
  await registerForPush(language);
}

/**
 * After the login has ended. The server deletes the token with the login; the phone gives up its own as well, because
 * the server may not hear of a logout without internet, and the messages are nothing for the next person
 */
export const leavePush = () =>
  enqueue(async () => {
    registered = null;
    const notifications = loadNotifications();
    await Promise.allSettled([
      notifications.setAutoServerRegistrationEnabledAsync(false),
      notifications.unregisterForNotificationsAsync(),
      notifications.dismissAllNotificationsAsync(),
    ]);
  });
