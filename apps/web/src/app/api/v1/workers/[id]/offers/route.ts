import { after } from "next/server";
import { notifyOffer } from "@/lib/notify";
import { endpoint, route } from "@/server/api/endpoint";
import { getSentOffer, getWorkerOffers, sendOffer } from "@/server/services/offers";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getWorkerOffers", ({ viewer, params }) => getWorkerOffers(viewer, params.id)),
  POST: endpoint("sendOffer", async ({ viewer, params, body }) => {
    const result = await sendOffer(viewer, params.id, body);
    if (!result.ok) return result;
    const { id } = result.data;
    after(() => notifyOffer(id));
    return getSentOffer(viewer, id);
  }),
});
