import { useRouter } from "expo-router";

import { useStrings } from "@/i18n";
import { useUnreadCount } from "@/notifications/queries";

import { CountButton } from "./count-button";

/** Opens the notifications, and shows how many are unread */
export function BellButton() {
  const { notifications } = useStrings();
  const router = useRouter();
  return (
    <CountButton
      icon="bell"
      title={notifications.title}
      count={useUnreadCount()}
      countLabel={notifications.unread}
      onPress={() => router.push("/notifications")}
    />
  );
}
