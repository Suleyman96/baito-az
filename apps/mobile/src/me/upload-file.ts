import type { BodyOf, UploadTicket } from "@baito/contracts";

import { api } from "@/api";
import { ApiError } from "@/api/errors";

import type { LocalFile } from "./local-file";
import { sendFile } from "./send-file";

/** 5 MB on a slow connection */
const longestUploadMs = 120_000;

async function send(file: LocalFile, ticket: UploadTicket) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), longestUploadMs);
  const status = await sendFile(file, ticket, controller.signal)
    .catch(() => {
      throw new ApiError(controller.signal.aborted ? "TIMEOUT" : "NETWORK");
    })
    .finally(() => clearTimeout(timer));
  if (status < 200 || status >= 300) throw new ApiError("INTERNAL");
}

/**
 * Sends a file and gives the id with which the API uses it, once. An address takes one file once, so trying again
 * starts with a new one.
 */
export async function uploadFile(purpose: BodyOf<"createUpload">["purpose"], file: LocalFile): Promise<string> {
  const ticket = await api("createUpload", {
    body: { purpose, fileName: file.name, mimeType: file.mimeType, size: file.size },
  });
  await send(file, ticket);
  const { id } = await api("completeUpload", { params: { id: ticket.id } });
  return id;
}
