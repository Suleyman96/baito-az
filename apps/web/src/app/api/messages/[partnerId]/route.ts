import { z } from "zod";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { showMessages } from "@/server/services/shown-messages";
import { getChat, MESSAGES_PER_PAGE } from "@/server/services/messages";

const seq = z.coerce.number().int().min(0).max(2_000_000_000).optional();
const querySchema = z.object({ after: seq, before: seq });
const headers = { "Cache-Control": "private, no-store" };

/** New messages for a conversation that is open (?after=), or older ones (?before=). Asking marks nothing as read. */
export async function GET(request: Request, { params }: RouteContext<"/api/messages/[partnerId]">) {
  const user = await getCurrentUser();
  if (!user) return Response.json(null, { status: 401, headers });
  const query = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({ after: query.get("after") ?? undefined, before: query.get("before") ?? undefined });
  if (!parsed.success) return Response.json(null, { status: 400, headers });
  const chat = await getChat(user, (await params).partnerId, parsed.data);
  if (!chat.ok) return Response.json(null, { status: 404, headers });
  const lang = query.get("lang") ?? "";
  const locale = hasLocale(lang) ? lang : defaultLocale;
  const { messages, canSend } = chat.data;
  return Response.json({ userId: user.id, canSend, full: messages.length === MESSAGES_PER_PAGE, messages: showMessages(messages, locale, getDictionary(locale)) }, { headers });
}
