import { after } from "next/server";
import { notifyOfferReply } from "@/lib/notify";
import { endpoint, route } from "@/server/api/endpoint";
import { getReceivedOffer, replyToOffer } from "@/server/services/offers";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("replyToOffer", async ({ viewer, params, body }) => {
    const result = await replyToOffer(viewer, params.id, { status: body.decision, reply: body.reply });
    if (!result.ok) return result;
    after(() => notifyOfferReply(params.id));
    return getReceivedOffer(viewer, params.id);
  }),
});
