import type { ChatMessage } from "@baito/contracts";

import type { Strings } from "@/i18n";
import { formatDate, toAzerbaijan } from "@/jobs/format-job";

const second = 1000;
const minute = 60 * second;

/**
 * How long an open conversation waits before it asks for new messages again; false: not until the person does
 * something. The same times as on the website: the server's database sleeps while nobody asks.
 */
export function nextPoll({ sinceMessage, sinceActivity }: { sinceMessage: number; sinceActivity: number }) {
  if (sinceActivity > 5 * minute && sinceMessage > 5 * minute) return false;
  return Math.min(sinceMessage, sinceActivity) < minute ? 4 * second : 12 * second;
}

/** One list by number, without repeats; the later copy of a message wins */
export function mergeMessages(...lists: ChatMessage[][]): ChatMessage[] {
  return [...new Map(lists.flat().map((message) => [message.seq, message])).values()].sort((a, b) => a.seq - b.seq);
}

/** The number up to which nothing is missing: new messages are asked for from here. 0 without any */
export function lastWithoutGap(messages: ChatMessage[]): number {
  const gap = messages.findIndex(({ seq }, index) => index > 0 && seq !== messages[index - 1]!.seq + 1);
  return (gap === -1 ? messages.at(-1) : messages[gap - 1])?.seq ?? 0;
}

/** Only tells one message from another, so it needs no secret randomness */
export const newClientKey = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.slice(0, 64);

const dayOf = (moment: string | number) => toAzerbaijan(moment).toISOString().slice(0, 10);

/** "Today", "Yesterday" or "24 dekabr, cümə", by the calendar of Azerbaijan */
export function messageDay(createdAt: string, strings: Strings, now = Date.now()): string {
  const day = dayOf(createdAt);
  if (day === dayOf(now)) return strings.chats.today;
  if (day === dayOf(now - 24 * 60 * minute)) return strings.chats.yesterday;
  return formatDate(createdAt, strings).long;
}

/** In the list of conversations: the time of today's messages, otherwise the day */
export const messageWhen = (createdAt: string, strings: Strings, now = Date.now()) =>
  dayOf(createdAt) === dayOf(now) ? messageTime(createdAt) : formatDate(createdAt, strings).short;

/** "14:05" */
export const messageTime = (createdAt: string) => toAzerbaijan(createdAt).toISOString().slice(11, 16);
