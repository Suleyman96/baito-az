import { endpoint, route } from "@/server/api/endpoint";
import { getConfig } from "@/server/services/config";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getConfig", () => getConfig(), { publicCache: "public, max-age=300, s-maxage=300" }),
});
