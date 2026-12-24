import { endpoint, route } from "@/server/api/endpoint";
import { createReport } from "@/server/services/reports";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("createReport", ({ viewer, body }) => createReport(viewer, body)),
});
