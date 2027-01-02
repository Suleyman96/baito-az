/**
 * threadId: messages with the same one are put together. Each gets its own, because a tap on a group that Android
 * makes by itself opens only the app, not what the message is about (from six messages on it makes one anyway).
 * tag: on Android a message takes the place of an earlier one with the same tag.
 */
export type PushMessage = { to: string; title: string; body: string; data: Record<string, string>; threadId: string; tag?: string };

/** This phone no longer has the app, or no longer allows messages: its token is of no use */
export const DEVICE_GONE = "DeviceNotRegistered";

/** error: the push service's code, never its text, which can contain the token */
export type PushTicketResult = { id: string } | { error: string };
export type PushReceipt = { error: string | null };

export type PushSender = {
  configured: boolean;
  /** At most MAX_PUSH_MESSAGES. One result per message, in the same order. Throws when the whole request failed */
  send(messages: PushMessage[]): Promise<PushTicketResult[]>;
  /** What became of messages that were taken some minutes ago. Unknown ids are missing in the answer */
  receipts(ids: string[]): Promise<Map<string, PushReceipt>>;
};

export const MAX_PUSH_MESSAGES = 100;
export const MAX_PUSH_RECEIPTS = 1000;
