import { endpoint, route } from "@/server/api/endpoint";
import { createUpload } from "@/server/services/uploads";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("createUpload", ({ viewer, body }) => createUpload(viewer, body)),
});
