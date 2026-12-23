import { endpoint, route } from "@/server/api/endpoint";
import { ok } from "@/server/services/result";
import { getMyReviews } from "@/server/services/reviews";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getMyReviews", async ({ viewer }) => ok(await getMyReviews(viewer))),
});
