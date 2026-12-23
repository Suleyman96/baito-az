import { endpoint, route } from "@/server/api/endpoint";
import { getMe, updateAccount } from "@/server/services/me";
import { ok } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getMe", async ({ viewer }) => ok(await getMe(viewer.id))),
  PATCH: endpoint("updateMe", async ({ viewer, body }) => {
    const result = await updateAccount(viewer, body);
    return result.ok ? ok(await getMe(viewer.id)) : result;
  }),
});
