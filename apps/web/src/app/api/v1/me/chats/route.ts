import { endpoint, route } from "@/server/api/endpoint";
import { getApiChats } from "@/server/services/chat-view";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getChats", ({ viewer }) => getApiChats(viewer)),
});
