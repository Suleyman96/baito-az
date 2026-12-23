import { endpoint, route } from "@/server/api/endpoint";
import { listWorkers } from "@/server/services/workers";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getWorkers", ({ query }) => listWorkers(query), { publicCache: "private, max-age=60" }),
});
