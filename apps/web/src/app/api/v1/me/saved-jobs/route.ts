import { endpoint, route } from "@/server/api/endpoint";
import { listSavedJobs } from "@/server/services/saved-jobs";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getSavedJobs", ({ viewer, query }) => listSavedJobs(viewer, query)),
});
