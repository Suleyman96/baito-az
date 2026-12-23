import { endpoint, route } from "@/server/api/endpoint";
import { createReview } from "@/server/services/reviews";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("createReview", ({ viewer, body }) => createReview(viewer, body)),
});
