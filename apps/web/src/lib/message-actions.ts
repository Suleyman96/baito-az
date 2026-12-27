"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import type { MessageErrorKey } from "@/lib/messages";
import * as messages from "@/server/services/messages";

/** Sends a message to someone the user hired, or who hired them. The page then asks for it like for any new one. */
export async function sendMessage(partnerId: string, text: string, clientKey: string): Promise<{ error?: MessageErrorKey }> {
  const user = await getCurrentUser();
  if (!user) return { error: "failed" };
  const result = await messages.sendMessage(user, String(partnerId), { text: String(text), clientKey: String(clientKey) });
  return result.ok ? {} : { error: result.error };
}

/** What the user has just been shown. Every number on the page is drawn anew when it changes. */
export async function markMessagesRead(partnerId: string, seq: number) {
  const user = await getCurrentUser();
  if (!user || !Number.isInteger(seq)) return;
  const { changed } = await messages.markChatRead(user, String(partnerId), seq);
  if (changed) refresh();
}
