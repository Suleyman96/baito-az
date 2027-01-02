import { endpoint, route } from "@/server/api/endpoint";
import { listReceivedApplications } from "@/server/services/received-applications";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getReceivedApplications", ({ viewer, query }) => listReceivedApplications(viewer, query)),
});
