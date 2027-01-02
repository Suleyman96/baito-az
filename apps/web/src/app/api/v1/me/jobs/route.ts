import { after } from "next/server";
import { notifyAdmins } from "@/lib/notify-admins";
import { endpoint, route } from "@/server/api/endpoint";
import { createOwnJob, listOwnJobs } from "@/server/services/own-job-view";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getOwnJobs", ({ viewer, query }) => listOwnJobs(viewer, query)),
  POST: endpoint("createJob", async ({ viewer, body }) => {
    const result = await createOwnJob(viewer, body);
    if (result.ok) after(notifyAdmins);
    return result;
  }),
});
