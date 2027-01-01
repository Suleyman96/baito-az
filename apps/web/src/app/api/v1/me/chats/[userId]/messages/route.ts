import { after } from "next/server";
import { notifyMessage } from "@/lib/notify-message";
import { endpoint, okExisting, route } from "@/server/api/endpoint";
import { messageProblem } from "@/server/services/chat-view";
import { sendMessage } from "@/server/services/messages";
import { ok } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("sendChatMessage", async ({ viewer, params, body }) => {
    const result = await sendMessage(viewer, params.userId, body);
    if (!result.ok) return messageProblem(result.error);
    const { seq, again } = result;
    if (again) return okExisting({ seq });
    after(() => notifyMessage(viewer, params.userId, seq));
    return ok({ seq });
  }),
});
