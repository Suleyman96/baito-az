import { z } from "zod";
import { dateTimeSchema, idSchema, imageSchema } from "./common";
import type { FieldErrorKey } from "./errors";
import { cleanText } from "./validation-rules";

// Messages between a job seeker and an employer, once one accepted the other

/** Characters in one message, not a limit on how many are written */
export const MAX_CHAT_MESSAGE = 4000;

/** id is the user's, for the address of the conversation and for reports. name: a company's, where there is one */
export const chatPartnerSchema = z.object({
  id: idSchema,
  name: z.string(),
  avatar: imageSchema.nullable(),
  /** false: blocked or deleted, nobody can write to them any more */
  active: z.boolean(),
});

export const chatMessageSchema = z.object({
  /** Its number in the conversation, from 1 without gaps */
  seq: z.number().int().positive(),
  mine: z.boolean(),
  /** null: deleted together with its author's account */
  text: z.string().nullable(),
  createdAt: dateTimeSchema,
  /** As it was sent, only for the user's own */
  clientKey: z.string().nullable(),
});
export type ChatMessage = z.output<typeof chatMessageSchema>;

/** Everyone the user can write to or has written with: the latest message first, then those without one */
export const chatsSchema = z.object({
  items: z.array(
    z.object({
      partner: chatPartnerSchema,
      /** The newest job the two agreed on; null for a general offer */
      jobTitle: z.string().nullable(),
      unread: z.number().int().nonnegative(),
      last: chatMessageSchema.nullable(),
    }),
  ),
});
export type Chats = z.output<typeof chatsSchema>;
export type Chat = Chats["items"][number];

/** At most one of the two: messages after a number, or the ones before it. Without either, the newest */
export const chatQuerySchema = z.object({
  after: z.coerce.number().int().nonnegative().optional(),
  before: z.coerce.number().int().positive().optional(),
});

/** At most 50 messages, the oldest first. Reading them marks nothing as read */
export const chatSchema = z.object({
  partner: chatPartnerSchema,
  jobTitle: z.string().nullable(),
  messages: z.array(chatMessageSchema),
  /** The number of the newest message, 0 without any */
  lastSeq: z.number().int().nonnegative(),
});
export type OpenChat = z.output<typeof chatSchema>;

/** clientKey: a new random value for each message. Sent again with the same one, it is saved once */
export const chatMessageBodySchema = z.object({
  text: z
    .string("messageRequired" satisfies FieldErrorKey)
    .transform(cleanText)
    .pipe(z.string().min(1, "messageRequired" satisfies FieldErrorKey).max(MAX_CHAT_MESSAGE, "chatMessageLong" satisfies FieldErrorKey)),
  clientKey: z.string().regex(/^[\w-]{8,64}$/),
});
export type ChatMessageBody = z.input<typeof chatMessageBodySchema>;
export const sentMessageSchema = z.object({ seq: z.number().int().positive() });

/** Everything up to this message was shown to the user */
export const readChatBodySchema = z.object({ seq: z.number().int().positive() });
