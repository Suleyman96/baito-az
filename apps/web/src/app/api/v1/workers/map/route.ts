import { endpoint, route } from "@/server/api/endpoint";
import { getWorkersMap } from "@/server/services/worker-map";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  // Kept by the app only, for moving the map back and forth: a shared copy would skip the check of its version
  GET: endpoint("getWorkersMap", ({ query }) => getWorkersMap(query), { publicCache: "private, max-age=60" }),
});
