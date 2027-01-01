import { endpoint, route } from "@/server/api/endpoint";
import { reportChat } from "@/server/services/reports";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("reportChat", ({ viewer, params, body }) => reportChat(viewer, params.userId, body)),
});
