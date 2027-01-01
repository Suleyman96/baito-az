import { endpoint, route } from "@/server/api/endpoint";
import { markChatRead } from "@/server/services/messages";
import { ok } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("readChat", async ({ viewer, params, body }) => {
    await markChatRead(viewer, params.userId, body.seq);
    return ok(null);
  }),
});
