import { useQueryClient } from "@tanstack/react-query";
import type { NotificationResponse } from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useEffectEvent } from "react";
import { AppState } from "react-native";
import { z } from "zod";

import { getSession, onSessionChange } from "@/auth/session";
import { getSide } from "@/auth/side";
import { useLanguage } from "@/i18n";
import { notificationScreen, openNotificationScreen } from "@/notifications/describe";
import { useReadNotifications } from "@/notifications/queries";

import { isPushAvailable, leavePush, loadNotifications, registerForPush } from "./push";

/** What the server sends along (docs/api.md). It is also enough for a type that this version does not know */
const pushDataSchema = z.object({ notificationId: z.string(), type: z.string(), jobId: z.string().nullish().catch(null) });

/** Keeps push messages in step with the login, and opens the right screen when the user taps one */
export function usePush() {
  const language = useLanguage();
  const queryClient = useQueryClient();
  const router = useRouter();
  const read = useReadNotifications();

  /** The lists and the numbers may all have changed */
  const reload = useEffectEvent(() => {
    if (getSession().status !== "user") return;
    queryClient.invalidateQueries({ queryKey: ["me"] });
    queryClient.invalidateQueries({ queryKey: ["jobs", "detail"] });
  });

  const open = useEffectEvent(({ notification }: NotificationResponse) => {
    const { success, data } = pushDataSchema.safeParse(notification.request.content.data);
    if (success && getSession().status === "user") read.mutate({ ids: [data.notificationId] });
    reload();
    openNotificationScreen(router, (success && notificationScreen(data.type, data.jobId, { side: getSide() })) || "/notifications");
  });

  const refresh = useEffectEvent(() => registerForPush(language));

  useEffect(() => {
    if (!isPushAvailable()) return;
    registerForPush(language);
    let wasUser = getSession().status === "user";
    const stopSession = onSessionChange(() => {
      const isUser = getSession().status === "user";
      if (isUser && !wasUser) registerForPush(language);
      if (!isUser && wasUser) leavePush();
      wasUser = isUser;
    });
    // The permission may have changed in the phone's settings
    const appState = AppState.addEventListener("change", (status) => {
      if (status === "active") registerForPush(language);
    });
    return () => {
      stopSession();
      appState.remove();
    };
  }, [language]);

  useEffect(() => {
    if (!isPushAvailable()) return;
    const notifications = loadNotifications();
    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    // The tap that started the app can be reported a second time
    let opened: string | null = null;
    function openOnce(response: NotificationResponse) {
      const { identifier } = response.notification.request;
      if (identifier === opened) return;
      opened = identifier;
      notifications.clearLastNotificationResponse();
      open(response);
    }

    const subscriptions = [
      notifications.addNotificationReceivedListener(() => reload()),
      notifications.addNotificationResponseReceivedListener(openOnce),
      // The system gave the phone a new token
      notifications.addPushTokenListener(() => refresh()),
    ];
    const first = notifications.getLastNotificationResponse();
    if (first) openOnce(first);
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);
}
