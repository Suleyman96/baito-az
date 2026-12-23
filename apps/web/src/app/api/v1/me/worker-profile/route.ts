import { after } from "next/server";
import { endpoint, route } from "@/server/api/endpoint";
import { deleteQueuedFiles } from "@/server/services/files";
import { getMe } from "@/server/services/me";
import { ok } from "@/server/services/result";
import { replaceWorkerProfile } from "@/server/services/worker-profile";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  PUT: endpoint("saveWorkerProfile", async ({ viewer, body }) => {
    const result = await replaceWorkerProfile(viewer, body);
    if (!result.ok) return result;
    // The work photos it removed
    after(deleteQueuedFiles);
    return ok(await getMe(viewer.id));
  }),
});
