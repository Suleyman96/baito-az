import { chatMessageBodySchema, MAX_CHAT_MESSAGE, toFieldErrors, type ChatMessage, type OpenChat } from "@baito/contracts";
import { radius, size, spacing } from "@baito/tokens";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, errorText, fieldErrorText } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import { useIsEmployer } from "@/auth/seeker-only";
import { useSession } from "@/auth/session";
import { useSideTexts } from "@/auth/side-texts";
import { lastWithoutGap, messageDay, messageTime, newClientKey } from "@/chats/messages";
import { useChatOnScreen } from "@/chats/on-screen";
import { useChat, useReadChat, useSendMessage } from "@/chats/queries";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { IconButton } from "@/components/icon-button";
import { Input } from "@/components/input";
import { LoginPrompt } from "@/components/login-prompt";
import { LoadProblem } from "@/components/problem";
import { Screen, useGoBack } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { Avatar } from "@/me/avatar";
import { ReportButton } from "@/reports/report-button";
import { useTheme } from "@/theme/theme";

/** The conversation with one employer or, for an employer, with one worker; the address has their user id */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<"/chats/[id]">();
  const { chats: texts } = useStrings();
  const { chatNotFound } = useSideTexts();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const chat = useChat(id, { watching: useIsFocused() });

  if (isUser && chat.data) return <Conversation key={id} userId={id} chat={{ ...chat, data: chat.data }} />;
  return (
    <Screen back title={isUser ? undefined : texts.title}>
      {!isUser ? (
        <LoginPrompt icon="chat" text={texts.guestText} />
      ) : chat.error instanceof ApiError && chat.error.code === "NOT_FOUND" ? (
        <EmptyState icon="chat" title={texts.notFound} text={chatNotFound} />
      ) : (
        <LoadProblem error={chat.error} loading={online && chat.isLoading} onRetry={chat.refetch} />
      )}
    </Screen>
  );
}

/** Written here and not among the saved ones yet */
type Unsaved = { key: string; text: string; error?: string; final?: boolean };
type Shown = { key: string; day?: string } & ({ saved: ChatMessage } | { unsaved: Unsaved });

type ConversationProps = { userId: string; chat: Omit<ReturnType<typeof useChat>, "data"> & { data: OpenChat } };

function Conversation({ userId, chat }: ConversationProps) {
  const strings = useStrings();
  const { chats: texts } = strings;
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const list = useRef<FlatList<Shown>>(null);
  const [unsaved, setUnsaved] = useState<Unsaved[]>([]);
  const sendMessage = useSendMessage(userId);
  const { partner, jobTitle, messages } = chat.data;
  useRead(userId, messages);
  useChatOnScreen(userId);
  useAnnounce(partner.name, messages);

  const savedKeys = new Set(messages.map(({ clientKey }) => clientKey));
  const waiting = unsaved.filter(({ key }) => !savedKeys.has(key));
  // The list is drawn from its end, so the newest comes first
  const shown: Shown[] = [
    ...messages.map((saved, index) => {
      const day = messageDay(saved.createdAt, strings);
      const before = messages[index - 1];
      const sameDay = before && messageDay(before.createdAt, strings) === day;
      return { key: `${saved.seq}`, saved, day: sameDay ? undefined : day };
    }),
    ...waiting.map((message) => ({ key: message.key, unsaved: message })),
  ].reverse();

  async function deliver(key: string, text: string) {
    try {
      await sendMessage(text, key);
    } catch (error) {
      const problem = errorText(error, strings);
      const final = error instanceof ApiError && Object.values(error.fields).includes("chatClosed");
      setUnsaved((current) => current.map((each) => (each.key === key ? { ...each, error: problem, final } : each)));
      AccessibilityInfo.announceForAccessibility(problem);
      if (final) chat.refetch();
    }
  }

  function send(text: string) {
    const key = newClientKey();
    chat.noteActivity();
    setUnsaved((current) => [...current, { key, text }]);
    list.current?.scrollToOffset({ offset: 0, animated: true });
    void deliver(key, text);
  }

  function retry({ key, text }: Unsaved) {
    setUnsaved((current) => current.map((each) => (each.key === key ? { key, text } : each)));
    void deliver(key, text);
  }

  const hasOlder = (messages[0]?.seq ?? 1) > 1;
  const loadOlder = () => !chat.older.isPending && chat.older.mutate();

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top }]}
      onTouchStart={chat.noteActivity}
    >
      <ChatHeader partner={partner} jobTitle={jobTitle} reportable={messages.some(({ mine, text }) => !mine && text)} />
      <FlatList
        ref={list}
        testID="messages"
        inverted={shown.length > 0}
        data={shown}
        keyExtractor={({ key }) => key}
        contentContainerStyle={styles.messages}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        maintainVisibleContentPosition={{ minIndexForVisible: 1, autoscrollToTopThreshold: 80 }}
        renderItem={({ item }) => (
          <View style={styles.message}>
            {item.day && (
              <Text variant="small" color="textSecondary" style={styles.day}>
                {item.day}
              </Text>
            )}
            {"saved" in item ? (
              <Bubble mine={item.saved.mine} who={item.saved.mine ? texts.you : `${partner.name}:`} note={messageTime(item.saved.createdAt)}>
                {item.saved.text ?? texts.deleted}
              </Bubble>
            ) : (
              <>
                <Bubble mine who={texts.you} note={item.unsaved.error ? undefined : texts.sending}>
                  {item.unsaved.text}
                </Bubble>
                {item.unsaved.error && (
                  <View style={styles.failed}>
                    <Text variant="small" color="textError" style={styles.failedText}>
                      {item.unsaved.error}
                    </Text>
                    {!item.unsaved.final && (
                      <Button variant="link" label={texts.retry} onPress={() => retry(item.unsaved)} />
                    )}
                  </View>
                )}
              </>
            )}
          </View>
        )}
        ListFooterComponent={
          hasOlder ? (
            <View style={styles.older}>
              {chat.older.isPending ? (
                <ActivityIndicator accessibilityLabel={strings.errors.loading} color={colors.actionPrimary} />
              ) : (
                <Button variant="link" label={texts.older} onPress={loadOlder} />
              )}
              {chat.older.error && (
                <Text variant="small" color="textError" accessibilityRole="alert">
                  {errorText(chat.older.error, strings)}
                </Text>
              )}
            </View>
          ) : undefined
        }
        ListEmptyComponent={<EmptyState icon="chat" title={texts.none} text={texts.emptyChat} />}
      />
      <View
        style={[
          styles.footer,
          { borderTopColor: colors.borderSubtle, paddingBottom: keyboardOpen ? spacing.xs : Math.max(insets.bottom, spacing.xs) },
        ]}
      >
        {partner.active ? (
          <Composer onSend={send} onActivity={chat.noteActivity} />
        ) : (
          <Text color="textSecondary" style={styles.closed}>
            {strings.fieldErrors.chatClosed}
          </Text>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

type ChatHeaderProps = { partner: OpenChat["partner"]; jobTitle: string | null; reportable: boolean };

function ChatHeader({ partner, jobTitle, reportable }: ChatHeaderProps) {
  const strings = useStrings();
  const goBack = useGoBack();
  const router = useRouter();
  const { colors } = useTheme();
  // Of an employer only the user is known here, not the company that has a page
  const hasPage = useIsEmployer() && partner.active;
  return (
    <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
      <IconButton icon="back" label={strings.back} color={colors.textPrimary} onPress={goBack} />
      <Pressable
        disabled={!hasPage}
        accessible={hasPage}
        accessibilityRole={hasPage ? "button" : undefined}
        accessibilityLabel={hasPage ? [`${strings.hiring.viewProfile}: ${partner.name}`, jobTitle].filter(Boolean).join(". ") : undefined}
        onPress={() => router.push({ pathname: "/worker/[id]", params: { id: partner.id } })}
        style={({ pressed }) => [styles.partner, pressed && styles.pressed]}
      >
        <Avatar name={partner.name} image={partner.avatar} size={40} />
        <View style={styles.names}>
          <Text variant="bodyStrong" accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {partner.name}
          </Text>
          {jobTitle && (
            <Text variant="small" color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {jobTitle}
            </Text>
          )}
        </View>
      </Pressable>
      {reportable && <ReportButton chat targetType="USER" targetId={partner.id} subject={partner.name} />}
    </View>
  );
}

function Composer({ onSend, onActivity }: { onSend: (text: string) => void; onActivity: () => void }) {
  const strings = useStrings();
  const { chats: texts } = strings;
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  function submit() {
    if (!text.trim()) return;
    const checked = chatMessageBodySchema.safeParse({ text, clientKey: newClientKey() });
    if (!checked.success) {
      const key = toFieldErrors(checked.error).text;
      setProblem(fieldErrorText(key ?? "invalid", strings));
      return;
    }
    setText("");
    onSend(checked.data.text);
  }

  return (
    <>
      {problem && (
        <Text variant="small" color="textError" accessibilityRole="alert">
          {problem}
        </Text>
      )}
      <View style={styles.composer}>
        <View style={styles.field}>
          <Input
            compact
            multiline
            label={texts.label}
            placeholder={texts.label}
            value={text}
            onChangeText={(value) => {
              setText(value);
              onActivity();
              if (value.trim().length <= MAX_CHAT_MESSAGE) setProblem(null);
            }}
          />
        </View>
        <View style={[styles.send, { backgroundColor: text.trim() ? colors.actionPrimary : colors.surfaceMuted }]}>
          <IconButton
            icon="send"
            label={texts.send}
            color={text.trim() ? colors.onActionPrimary : colors.textPlaceholder}
            disabled={!text.trim()}
            accessibilityState={{ disabled: !text.trim() }}
            onPress={submit}
          />
        </View>
      </View>
    </>
  );
}

type BubbleProps = {
  mine: boolean;
  /** Sides and colours say it to those who see them */
  who: string;
  note?: string;
  children: ReactNode;
};

function Bubble({ mine, who, note, children }: BubbleProps) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={[who, children, note].filter(Boolean).join(" ")}
      style={[
        styles.bubble,
        mine ? styles.mine : styles.theirs,
        { backgroundColor: mine ? colors.statusNewBackground : colors.surfaceMuted },
      ]}
    >
      <Text selectable>{children}</Text>
      {note && (
        <Text variant="caption" color="textSecondary" style={styles.note}>
          {note}
        </Text>
      )}
    </View>
  );
}

/** Tells the server what was seen, once it is on a screen that someone looks at */
function useRead(userId: string, messages: ChatMessage[]) {
  const readChat = useReadChat(userId);
  const focused = useIsFocused();
  const marked = useRef(0);
  const complete = lastWithoutGap(messages);
  const last = messages.findLast(({ mine, seq }) => !mine && seq <= complete)?.seq ?? 0;

  const mark = useEffectEvent(() => {
    const away = ["background", "inactive"].includes(AppState.currentState ?? "");
    if (!focused || away || last <= marked.current) return;
    const before = marked.current;
    marked.current = last;
    readChat(last).catch(() => {
      // No internet: the next message or visit does it
      marked.current = before;
    });
  });

  useEffect(() => mark(), [last, focused]);
  useEffect(() => {
    const appState = AppState.addEventListener("change", () => mark());
    return () => appState.remove();
  }, []);
}

/** Screen readers say a message that comes in while the conversation is open */
function useAnnounce(name: string, messages: ChatMessage[]) {
  const { chats } = useStrings();
  const last = messages.at(-1)?.seq ?? 0;
  const announced = useRef(last);
  const announce = useEffectEvent(() => {
    const news = messages.filter(({ seq, mine }) => seq > announced.current && !mine);
    announced.current = last;
    if (news.length === 0) return;
    AccessibilityInfo.announceForAccessibility(
      news.map(({ text }) => fill(chats.incoming, { name, text: text ?? chats.deleted })).join(" "),
    );
  });
  useEffect(() => announce(), [last]);
}

/** The keyboard covers the phone's own bar at the bottom, so nothing has to keep clear of it then */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const when = Platform.OS === "ios" ? (["keyboardWillShow", "keyboardWillHide"] as const) : (["keyboardDidShow", "keyboardDidHide"] as const);
    const subscriptions = [
      Keyboard.addListener(when[0], () => setOpen(true)),
      Keyboard.addListener(when[1], () => setOpen(false)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);
  return open;
}

const pageWidth = { width: "100%", maxWidth: 640, alignSelf: "center" } as const;

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingLeft: spacing.xxs,
    paddingRight: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
  },
  partner: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: size.touchTarget },
  pressed: { opacity: 0.6 },
  names: { flex: 1 },
  messages: { ...pageWidth, flexGrow: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  message: { paddingVertical: spacing.xxs },
  day: { textAlign: "center", paddingVertical: spacing.sm },
  bubble: { maxWidth: "85%", paddingHorizontal: 14, paddingVertical: spacing.xs, borderRadius: radius.control },
  mine: { alignSelf: "flex-end" },
  theirs: { alignSelf: "flex-start" },
  note: { alignSelf: "flex-end" },
  failed: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", columnGap: spacing.sm },
  failedText: { flexShrink: 1, textAlign: "right" },
  older: { alignItems: "center", paddingVertical: spacing.xs },
  footer: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, borderTopWidth: 1 },
  composer: { ...pageWidth, flexDirection: "row", alignItems: "flex-end", gap: spacing.xs },
  field: { flex: 1 },
  send: { borderRadius: radius.full, marginBottom: (size.input - size.touchTarget) / 2 },
  closed: { textAlign: "center", paddingVertical: spacing.sm },
});
