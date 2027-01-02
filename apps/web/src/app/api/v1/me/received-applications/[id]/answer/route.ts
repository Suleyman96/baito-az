import { after } from "next/server";
import { notifyAnswer } from "@/lib/notify";
import { endpoint, route } from "@/server/api/endpoint";
import { answerApplication } from "@/server/services/received-applications";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("answerApplication", async ({ viewer, params, body }) => {
    const result = await answerApplication(viewer, params.id, body.status);
    if (result.ok) after(() => notifyAnswer(params.id, body.status));
    return result;
  }),
});
