import { after } from "next/server";
import { notifyOfferCancelled } from "@/lib/notify";
import { endpoint, route } from "@/server/api/endpoint";
import { cancelOffer, getSentOffer } from "@/server/services/offers";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("cancelSentOffer", async ({ viewer, params }) => {
    const result = await cancelOffer(viewer, params.id);
    if (!result.ok) return result;
    after(() => notifyOfferCancelled(params.id));
    return getSentOffer(viewer, params.id);
  }),
});
