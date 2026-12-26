import { getCurrentUser } from "@/lib/auth/session";
import { countUnread } from "@/server/services/notifications";

/** For the bell of a page that stays open (NotificationBell). Only counts: nothing is seen by asking. */
export async function GET() {
  const user = await getCurrentUser();
  return Response.json(user && { userId: user.id, count: await countUnread(user) }, { headers: { "Cache-Control": "private, no-store" } });
}
