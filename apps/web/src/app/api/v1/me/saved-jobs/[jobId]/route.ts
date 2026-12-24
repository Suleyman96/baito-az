import { endpoint, route } from "@/server/api/endpoint";
import { saveJob, unsaveJob } from "@/server/services/saved-jobs";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  PUT: endpoint("saveJob", ({ viewer, params }) => saveJob(viewer, params.jobId)),
  DELETE: endpoint("unsaveJob", ({ viewer, params }) => unsaveJob(viewer, params.jobId)),
});
