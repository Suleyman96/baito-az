import { after } from "next/server";
import { endpoint, route } from "@/server/api/endpoint";
import { deleteQueuedFiles } from "@/server/services/files";
import { setAvatar } from "@/server/services/own-files";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  PUT: endpoint("setAvatar", ({ viewer, body }) => {
    // The file it replaces
    after(deleteQueuedFiles);
    return setAvatar(viewer, body.uploadId);
  }),
});
