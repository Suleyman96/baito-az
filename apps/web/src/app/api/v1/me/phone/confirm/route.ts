import { endpoint, route } from "@/server/api/endpoint";
import { getMe } from "@/server/services/me";
import { codeProblem, confirmPhone } from "@/server/services/phone-codes";
import { ok } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("confirmPhone", async ({ viewer, body, client }) => {
    const { error } = await confirmPhone(viewer, body.code, client);
    return error ? codeProblem(error) : ok(await getMe(viewer.id));
  }),
});
