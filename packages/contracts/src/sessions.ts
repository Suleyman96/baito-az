import { z } from "zod";
import { dateTimeSchema, idSchema } from "./common";
import { DEVICE_PLATFORMS, LOCALES, SESSION_KINDS } from "./enums";

/** A place where the user is logged in */
export const sessionSchema = z.object({
  id: idSchema,
  kind: z.enum(SESSION_KINDS),
  deviceName: z.string().nullable(),
  createdAt: dateTimeSchema,
  /** Correct to about a day */
  lastUsedAt: dateTimeSchema,
  /** The session this request was made with */
  current: z.boolean(),
});
export type Session = z.output<typeof sessionSchema>;

/** Last used first. Not paged */
export const sessionsSchema = z.object({ items: z.array(sessionSchema) });
export type Sessions = z.output<typeof sessionsSchema>;

/** Belongs to the current session: logging out removes it */
export const pushTokenBodySchema = z.object({
  token: z.string().max(200).regex(/^Expo(?:nent)?PushToken\[[^\]\s]+\]$/),
  platform: z.enum(DEVICE_PLATFORMS),
  /** Language of the messages */
  locale: z.enum(LOCALES),
});
export type PushTokenBody = z.input<typeof pushTokenBodySchema>;
