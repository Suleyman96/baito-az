import { endpoint, route } from "@/server/api/endpoint";
import { setPushToken } from "@/server/services/push";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  PUT: endpoint("setPushToken", ({ viewer, body }) => setPushToken(viewer, body)),
});
