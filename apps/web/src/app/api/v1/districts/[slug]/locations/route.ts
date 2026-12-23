import { endpoint, route } from "@/server/api/endpoint";
import { getLocations } from "@/server/services/config";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  // Official place lists change rarely. Kept by the app only: a shared copy would skip the check of its version
  GET: endpoint("getLocations", ({ params }) => getLocations(params.slug), { publicCache: "private, max-age=3600" }),
});
