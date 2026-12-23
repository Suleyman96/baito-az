import { endpoint, route } from "@/server/api/endpoint";
import { getJobsMap } from "@/server/services/jobs";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  // Kept by the app only, for moving the map back and forth: a shared copy would skip the check of its version
  GET: endpoint("getJobsMap", ({ query }) => getJobsMap(query), { publicCache: "private, max-age=60" }),
});
