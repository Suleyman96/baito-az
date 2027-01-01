import { useRouter } from "expo-router";

import { useSession } from "@/auth/session";
import { CountButton } from "@/components/count-button";
import { useStrings } from "@/i18n";
import { useMe } from "@/me/queries";

/** Opens the messages, and shows in how many conversations there is something new. Nothing for guests, who have none */
export function ChatsButton() {
  const { chats } = useStrings();
  const router = useRouter();
  const unread = useMe().data?.unreadChats ?? 0;
  if (useSession().status !== "user") return null;
  return (
    <CountButton
      icon="chat"
      title={chats.title}
      count={unread}
      countLabel={chats.unread}
      onPress={() => router.push("/chats")}
    />
  );
}
