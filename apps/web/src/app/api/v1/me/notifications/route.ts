import { endpoint, route } from "@/server/api/endpoint";
import { listNotifications } from "@/server/services/notifications";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getNotifications", ({ viewer, query }) => listNotifications(viewer, query)),
});
