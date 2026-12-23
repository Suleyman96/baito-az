import { endpoint, route } from "@/server/api/endpoint";
import { getJob } from "@/server/services/jobs";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getJob", ({ viewer, params, position }) => getJob(viewer, params.id, position)),
});
