import { endpoint, route } from "@/server/api/endpoint";
import { toChangedJob } from "@/server/services/own-job-view";
import { reactivateJob } from "@/server/services/own-jobs";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("reactivateJob", async ({ viewer, params, body }) => {
    const result = await reactivateJob(viewer, params.id, body);
    return result.ok ? toChangedJob(viewer, params.id, "reactivate") : result;
  }),
});
