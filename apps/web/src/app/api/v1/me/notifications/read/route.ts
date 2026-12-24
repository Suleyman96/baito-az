import { endpoint, route } from "@/server/api/endpoint";
import { readNotifications } from "@/server/services/notifications";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("readNotifications", ({ viewer, body }) => readNotifications(viewer, body)),
});
