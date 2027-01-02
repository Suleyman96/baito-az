import { endpoint, route } from "@/server/api/endpoint";
import { getOwnCompany, updateOwnCompany } from "@/server/services/own-company";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getMyCompany", ({ viewer }) => getOwnCompany(viewer)),
  PUT: endpoint("updateMyCompany", ({ viewer, body }) => updateOwnCompany(viewer, body)),
});
