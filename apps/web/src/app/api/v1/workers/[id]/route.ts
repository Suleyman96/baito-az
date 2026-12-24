import { endpoint, route } from "@/server/api/endpoint";
import { getWorker } from "@/server/services/workers";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getWorker", ({ viewer, params }) => getWorker(viewer, params.id)),
});
