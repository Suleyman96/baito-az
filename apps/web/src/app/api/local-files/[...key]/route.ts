import { chooseStorage } from "@/server/storage/choose";
import { receiveLocalUpload } from "@/server/storage/local";

function isLocal() {
  try {
    return chooseStorage(process.env) === "local";
  } catch {
    return false;
  }
}

/** Takes the place of the real store's upload address while developing and testing. It does not exist anywhere else. */
export async function PUT(request: Request, { params }: RouteContext<"/api/local-files/[...key]">) {
  if (!isLocal()) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return receiveLocalUpload(request, (await params).key.join("/"));
}
