import { endpoint, route } from "@/server/api/endpoint";
import { listReceivedOffers } from "@/server/services/offers";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getOffers", ({ viewer, query }) => listReceivedOffers(viewer, query)),
});
