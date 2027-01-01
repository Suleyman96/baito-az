import { endpoint, route } from "@/server/api/endpoint";
import { resetPassword } from "@/server/services/passwords";
import { codeProblem, resetWithCode } from "@/server/services/phone-codes";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("resetPasswordWithCode", async ({ body, client }) => {
    const result = await resetWithCode(body.phone, body.code, client);
    return "error" in result ? codeProblem(result.error) : resetPassword(result.token, body.newPassword);
  }),
});
