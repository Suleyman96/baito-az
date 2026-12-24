import { endpoint, route } from "@/server/api/endpoint";
import { listOwnApplications } from "@/server/services/applications";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getMyApplications", ({ viewer, query }) => listOwnApplications(viewer, query)),
});
