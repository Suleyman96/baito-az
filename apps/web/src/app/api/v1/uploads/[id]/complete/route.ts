import { endpoint, route } from "@/server/api/endpoint";
import { completeUpload } from "@/server/services/uploads";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("completeUpload", ({ viewer, params }) => completeUpload(viewer, params.id)),
});
