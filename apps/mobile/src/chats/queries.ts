import type { OpenChat } from "@baito/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import { api } from "@/api";
import { useSession } from "@/auth/session";
import { meKey } from "@/me/queries";

import { lastWithoutGap, mergeMessages, nextPoll } from "./messages";

const chatsKey = ["me", "chats"];
const chatKey = (userId: string) => ["me", "chat", userId];

/** How many answers one look for new messages may take: enough after days away, and never endless */
const mostAnswers = 20;

/** Everyone the user can write to, the latest message first */
export function useChats() {
  return useQuery({
    queryKey: chatsKey,
    queryFn: ({ signal }) => api("getChats", { signal }),
    select: ({ items }) => items,
    enabled: useSession().status === "user",
    staleTime: 0,
  });
}

/** A conversation with all its messages loaded so far. While it is looked at, it asks for new ones by itself */
export function useChat(userId: string, { watching }: { watching: boolean }) {
  const queryClient = useQueryClient();
  const queryKey = chatKey(userId);
  const lastActivity = useRef(0);
  const saved = () => queryClient.getQueryData<OpenChat>(queryKey);

  const chat = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const params = { userId };
      let after = lastWithoutGap(saved()?.messages ?? []);
      let answer = await api("getChat", { params, query: after ? { after } : {}, signal });
      let messages = answer.messages;
      // More was written than fits into one answer
      for (let count = 1; after && messages.length && answer.lastSeq > messages.at(-1)!.seq && count < mostAnswers; count++) {
        after = messages.at(-1)!.seq;
        answer = await api("getChat", { params, query: { after }, signal });
        messages = mergeMessages(messages, answer.messages);
      }
      // Earlier messages may have been loaded meanwhile
      return { ...answer, messages: mergeMessages(saved()?.messages ?? [], messages) };
    },
    enabled: useSession().status === "user" && userId !== "",
    staleTime: 0,
    refetchInterval: ({ state }) => {
      if (!watching || !state.data) return false;
      const last = state.data.messages.at(-1);
      return nextPoll({
        sinceMessage: last ? Date.now() - Date.parse(last.createdAt) : Infinity,
        sinceActivity: Date.now() - lastActivity.current,
      });
    },
  });

  const older = useMutation({
    mutationFn: async () => {
      const before = saved()?.messages[0]?.seq;
      if (!before || before <= 1) return;
      const answer = await api("getChat", { params: { userId }, query: { before } });
      queryClient.setQueryData<OpenChat>(
        queryKey,
        (data) => data && { ...data, messages: mergeMessages(answer.messages, data.messages) },
      );
    },
  });

  return {
    ...chat,
    older,
    /** The person is there: asks often again, and at once if it had stopped */
    noteActivity: () => {
      const paused = Date.now() - lastActivity.current > 60_000;
      lastActivity.current = Date.now();
      if (paused && chat.data && !chat.isFetching) chat.refetch();
    },
  };
}

/** Everything up to this message was on the screen */
export function useReadChat(userId: string) {
  const queryClient = useQueryClient();
  return async (seq: number) => {
    await api("readChat", { params: { userId }, body: { seq } });
    queryClient.invalidateQueries({ queryKey: meKey });
    queryClient.invalidateQueries({ queryKey: chatsKey });
  };
}

export function useSendMessage(userId: string) {
  const queryClient = useQueryClient();
  return async (text: string, clientKey: string) => {
    await api("sendChatMessage", { params: { userId }, body: { text, clientKey } });
    queryClient.invalidateQueries({ queryKey: chatsKey });
    // The message itself comes with the others, under its number
    await queryClient.invalidateQueries({ queryKey: chatKey(userId) });
  };
}
