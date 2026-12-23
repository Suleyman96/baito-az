import { endpoint, route } from "@/server/api/endpoint";
import { ok } from "@/server/services/result";
import { endSession } from "@/server/services/sessions";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("logout", async ({ viewer }) => {
    await endSession(viewer, viewer.sessionId);
    // Already logged out by a second request is fine too
    return ok(null);
  }),
});
