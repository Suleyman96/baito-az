import { endpoint, route } from "@/server/api/endpoint";
import { getApiChat } from "@/server/services/chat-view";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getChat", ({ viewer, params, query }) => getApiChat(viewer, params.userId, query)),
});
