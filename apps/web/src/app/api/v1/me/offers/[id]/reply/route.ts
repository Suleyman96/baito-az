import { endpoint, route } from "@/server/api/endpoint";
import { getReceivedOffer, replyToOffer } from "@/server/services/offers";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("replyToOffer", async ({ viewer, params, body }) => {
    const result = await replyToOffer(viewer, params.id, { status: body.decision, reply: body.reply });
    return result.ok ? getReceivedOffer(viewer, params.id) : result;
  }),
});
