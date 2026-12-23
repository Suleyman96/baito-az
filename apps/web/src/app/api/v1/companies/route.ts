import { endpoint, route } from "@/server/api/endpoint";
import { listCompanies } from "@/server/services/companies";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getCompanies", ({ query }) => listCompanies(query), { publicCache: "private, max-age=60" }),
});
