import type { Locale } from "@/i18n/config";

// Messages between an employer and a job seeker: what both the server and the browser need. No database here

/** Characters in one message, not a limit on how many are written */
export const MESSAGE_MAX = 4000;

export type MessageErrorKey = "empty" | "tooLong" | "closed" | "tooManyRequests" | "failed";

/** A message as the page shows it. Dates are written on the server: browsers do not all know Azerbaijani months */
export type ShownMessage = { seq: number; mine: boolean; text: string | null; time: string; day: string; clientKey: string | null };

const BAKU = { timeZone: "Asia/Baku" } as const;
const dayKey = (date: Date) => new Intl.DateTimeFormat("en-CA", BAKU).format(date);

export const messageTime = (date: Date) => new Intl.DateTimeFormat("en-GB", { ...BAKU, hour: "2-digit", minute: "2-digit" }).format(date);

/** "Today", "Yesterday" or the date, with the year when it is not this one */
export function messageDay(date: Date, lang: Locale, texts: { today: string; yesterday: string }, now = new Date()) {
  const key = dayKey(date);
  if (key === dayKey(now)) return texts.today;
  if (key === dayKey(new Date(now.getTime() - 24 * 60 * 60 * 1000))) return texts.yesterday;
  const sameYear = key.slice(0, 4) === dayKey(now).slice(0, 4);
  return new Intl.DateTimeFormat(lang, { ...BAKU, day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) }).format(date);
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/**
 * How long an open conversation waits before it asks for new messages again; null: not until the person does something.
 * The database sleeps while nobody asks, so a page that is only left open must stop.
 */
export function nextPoll({ sinceMessage, sinceActivity }: { sinceMessage: number; sinceActivity: number }): number | null {
  if (sinceActivity > 5 * MINUTE && sinceMessage > 5 * MINUTE) return null;
  return Math.min(sinceMessage, sinceActivity) < MINUTE ? 4 * SECOND : 12 * SECOND;
}

/** One list by number, without repeats; the later copy of a message wins */
export function mergeMessages(...lists: ShownMessage[][]): ShownMessage[] {
  return [...new Map(lists.flat().map((message) => [message.seq, message])).values()].sort((a, b) => a.seq - b.seq);
}

/** The number up to which nothing is missing: new messages are asked for from here. 0 without any */
export function lastWithoutGap(messages: ShownMessage[]): number {
  const gap = messages.findIndex(({ seq }, i) => i > 0 && seq !== messages[i - 1].seq + 1);
  return (gap === -1 ? messages.at(-1) : messages[gap - 1])?.seq ?? 0;
}
