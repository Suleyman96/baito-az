import "server-only";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { messageDay, messageTime, type ShownMessage } from "@/lib/messages";
import type { ChatMessage } from "./messages";

/** Messages with their day and time in words, for the page and for what it asks for later */
export const showMessages = (messages: ChatMessage[], lang: Locale, dict: Dictionary): ShownMessage[] =>
  messages.map(({ createdAt, ...message }) => ({ ...message, time: messageTime(createdAt), day: messageDay(createdAt, lang, dict.messages) }));
