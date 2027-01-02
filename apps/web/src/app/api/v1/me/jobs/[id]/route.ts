import { after } from "next/server";
import { notifyAdmins } from "@/lib/notify-admins";
import { endpoint, route } from "@/server/api/endpoint";
import { deleteQueuedFiles } from "@/server/services/files";
import { getOwnJob, updateOwnJob } from "@/server/services/own-job-view";
import { ok } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getOwnJob", ({ viewer, params, query }) => getOwnJob(viewer, params.id, query)),
  PUT: endpoint("updateJob", async ({ viewer, params, body }) => {
    const result = await updateOwnJob(viewer, params.id, body);
    if (!result.ok) return result;
    const { job, live, removed } = result.data;
    if (removed) after(deleteQueuedFiles);
    if (!live) after(notifyAdmins);
    return ok(job);
  }),
});
