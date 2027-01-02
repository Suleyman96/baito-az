import { endpoint, route } from "@/server/api/endpoint";
import { getReceivedApplication } from "@/server/services/received-applications";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getReceivedApplication", ({ viewer, params }) => getReceivedApplication(viewer, params.id)),
});
