import { after } from "next/server";
import { notifyWithdrawal } from "@/lib/notify";
import { endpoint, route } from "@/server/api/endpoint";
import { withdrawApplication } from "@/server/services/applications";
import { deleteQueuedFiles } from "@/server/services/files";
import { ok } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("withdrawApplication", async ({ viewer, params }) => {
    const result = await withdrawApplication(viewer, params.id);
    if (!result.ok) return result;
    const { application, changed } = result.data;
    if (changed) {
      after(() => notifyWithdrawal(application.id));
      after(deleteQueuedFiles);
    }
    return ok(application);
  }),
});
