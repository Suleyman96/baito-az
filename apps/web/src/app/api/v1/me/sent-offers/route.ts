import { endpoint, route } from "@/server/api/endpoint";
import { listSentOffers } from "@/server/services/offers";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getSentOffers", ({ viewer, query }) => listSentOffers(viewer, query)),
});
