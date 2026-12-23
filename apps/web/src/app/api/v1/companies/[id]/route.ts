import { endpoint, route } from "@/server/api/endpoint";
import { getCompany } from "@/server/services/companies";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getCompany", ({ params }) => getCompany(params.id), { publicCache: "private, max-age=60" }),
});
