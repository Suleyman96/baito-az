import { endpoint, route } from "@/server/api/endpoint";
import { listJobs } from "@/server/services/jobs";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getJobs", ({ viewer, query, position }) => listJobs(viewer, query, position)),
});
