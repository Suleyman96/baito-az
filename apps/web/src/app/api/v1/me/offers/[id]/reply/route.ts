import { after } from "next/server";
import { notificationKey } from "@/lib/notification-key";
import { endpoint, route } from "@/server/api/endpoint";
import { getReceivedOffer, replyToOffer } from "@/server/services/offers";
import { sendPush } from "@/server/services/push";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("replyToOffer", async ({ viewer, params, body }) => {
    const result = await replyToOffer(viewer, params.id, { status: body.decision, reply: body.reply });
    if (!result.ok) return result;
    after(() => sendPush({ sendKey: notificationKey.offerReply(params.id) }));
    return getReceivedOffer(viewer, params.id);
  }),
});
