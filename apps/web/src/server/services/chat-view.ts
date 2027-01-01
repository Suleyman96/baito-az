import "server-only";
import type { ChatMessage as ApiMessage, Chats, OpenChat } from "@baito/contracts";
import type { MessageErrorKey } from "@/lib/messages";
import { apiImage } from "./job-view";
import { getChat, getChatJobTitle, listChats, type ChatMessage } from "./messages";
import { fail, failForm, ok, type Failure, type Result, type Viewer } from "./result";

// How the API shows conversations; the rules are in messages.ts

type Person = Pick<Viewer, "id" | "role">;
type Partner = { id: string; name: string; avatarId: string | null; active: boolean };

const toPartner = ({ id, name, avatarId, active }: Partner) => ({ id, name, avatar: avatarId ? apiImage(avatarId) : null, active });
const toMessage = (message: ChatMessage): ApiMessage => ({ ...message, createdAt: message.createdAt.toISOString() });

export async function getApiChats(viewer: Person): Promise<Result<Chats>> {
  const chats = await listChats(viewer);
  return ok({ items: chats.map(({ partner, last, ...chat }) => ({ ...chat, partner: toPartner(partner), last: last && toMessage(last) })) });
}

export async function getApiChat(viewer: Person, partnerId: string, range: { after?: number; before?: number }): Promise<Result<OpenChat>> {
  const [chat, jobTitle] = await Promise.all([getChat(viewer, partnerId, range), getChatJobTitle(viewer, partnerId)]);
  if (!chat.ok) return chat;
  const { partner, messages, lastSeq } = chat.data;
  return ok({ partner: toPartner(partner), jobTitle, messages: messages.map(toMessage), lastSeq });
}

/** Why a message was not saved */
export function messageProblem(error: MessageErrorKey): Failure {
  switch (error) {
    case "empty":
      return fail("VALIDATION", { text: "messageRequired" });
    case "tooLong":
      return fail("VALIDATION", { text: "chatMessageLong" });
    case "closed":
      return failForm("CONFLICT", "chatClosed");
    case "tooManyRequests":
      return failForm("RATE_LIMITED", "tooManyRequests");
    case "failed":
      return fail("VALIDATION", { clientKey: "invalid" });
  }
}
