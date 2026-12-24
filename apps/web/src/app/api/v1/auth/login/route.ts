import { endpoint, route } from "@/server/api/endpoint";
import { toAuthSession } from "@/server/api/auth-session";
import { logIn } from "@/server/services/auth";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("login", async ({ body, client }) => toAuthSession(await logIn(body, { kind: "MOBILE", name: body.deviceName }, client))),
});
