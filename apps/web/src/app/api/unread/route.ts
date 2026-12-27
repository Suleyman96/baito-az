import { getCurrentUser } from "@/lib/auth/session";
import { countUnreadChats } from "@/server/services/messages";
import { countUnread } from "@/server/services/notifications";

/** For the header of a page that stays open (HeaderCounts). Only counts: nothing is seen by asking. */
export async function GET() {
  const user = await getCurrentUser();
  const [count, chats] = user ? await Promise.all([countUnread(user), countUnreadChats(user)]) : [0, 0];
  return Response.json(user && { userId: user.id, count, chats }, { headers: { "Cache-Control": "private, no-store" } });
}
