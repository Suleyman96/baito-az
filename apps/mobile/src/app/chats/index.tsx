import type { Chat } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useSession } from "@/auth/session";
import { useSideTexts } from "@/auth/side-texts";
import { messageWhen } from "@/chats/messages";
import { useChats } from "@/chats/queries";
import { CountBadge } from "@/components/count-badge";
import { EmptyState } from "@/components/empty-state";
import { LoginPrompt } from "@/components/login-prompt";
import { PagedScreen } from "@/components/paged-screen";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { Avatar } from "@/me/avatar";
import { PushPrompt } from "@/push/push-prompt";
import { useTheme } from "@/theme/theme";

export default function ChatsScreen() {
  const { chats } = useStrings();
  return useSession().status === "user" ? (
    <Chats />
  ) : (
    <Screen back title={chats.title}>
      <LoginPrompt icon="chat" text={chats.guestText} />
    </Screen>
  );
}

function Chats() {
  const { chats: texts } = useStrings();
  const { chats: emptyText } = useSideTexts();
  const router = useRouter();
  const list = useChats();
  const { refetch } = list;
  // Also when coming back from a conversation, which may have got new messages
  useFocusEffect(useCallback(() => void refetch(), [refetch]));
  return (
    <PagedScreen
      back
      title={texts.title}
      header={
        <View style={styles.top}>
          <PushPrompt onlyNew />
        </View>
      }
      // The server gives all of them at once
      list={{ ...list, hasNextPage: false, isFetchingNextPage: false, isFetchNextPageError: false, fetchNextPage: refetch }}
      keyOf={({ partner }) => partner.id}
      renderItem={(chat) => (
        <ChatRow
          chat={chat}
          onPress={() => router.push({ pathname: "/chats/[id]", params: { id: chat.partner.id } })}
        />
      )}
      empty={<EmptyState icon="chat" title={texts.emptyTitle} text={emptyText} />}
    />
  );
}

function ChatRow({ chat: { partner, jobTitle, unread, last }, onPress }: { chat: Chat; onPress: () => void }) {
  const strings = useStrings();
  const { chats: texts } = strings;
  const { colors } = useTheme();
  const text = !last ? texts.none : [last.mine && texts.you, last.text ?? texts.deleted].filter(Boolean).join(" ");
  const when = last && messageWhen(last.createdAt, strings);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[partner.name, unread > 0 && fill(texts.unreadHere, { count: unread }), jobTitle, text, when]
        .filter(Boolean)
        .join(". ")}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.borderSubtle }, pressed && styles.pressed]}
    >
      <Avatar name={partner.name} image={partner.avatar} size={48} />
      <View style={styles.texts}>
        <View style={styles.line}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.main}>
            {partner.name}
          </Text>
          {when && (
            <Text variant="small" color="textSecondary">
              {when}
            </Text>
          )}
        </View>
        {jobTitle && (
          <Text variant="small" color="textSecondary" numberOfLines={1}>
            {jobTitle}
          </Text>
        )}
        <View style={styles.line}>
          <Text weight={unread > 0 ? "700" : "500"} numberOfLines={1} style={styles.main}>
            {text}
          </Text>
          <CountBadge count={unread} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { paddingTop: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1 },
  texts: { flex: 1, gap: 2 },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  main: { flex: 1 },
  pressed: { opacity: 0.6 },
});
