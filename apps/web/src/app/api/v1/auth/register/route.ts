import { endpoint, route } from "@/server/api/endpoint";
import { toAuthSession } from "@/server/api/auth-session";
import { register } from "@/server/services/auth";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("register", async ({ body, client }) => toAuthSession(await register(body, { kind: "MOBILE", name: body.deviceName }, client))),
});
