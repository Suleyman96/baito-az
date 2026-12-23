import { after } from "next/server";
import { endpoint, route } from "@/server/api/endpoint";
import { requestPasswordReset, sendPasswordResetLink } from "@/server/services/passwords";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("requestPasswordReset", async ({ body, client }) => {
    const result = await requestPasswordReset(body.email, client);
    // After the answer, so its timing does not tell whether the account exists
    if (result.ok) after(() => sendPasswordResetLink(body.email, body.locale));
    return result;
  }),
});
