import type { Resume, UploadTicket } from "@baito/contracts";

import { api } from "@/api";
import { ApiError } from "@/api/errors";

import type { ResumeFile } from "./resume-file";
import { forgetFile, sendFile } from "./send-file";

/** 5 MB on a slow connection */
const longestUploadMs = 120_000;

async function send(file: ResumeFile, ticket: UploadTicket) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), longestUploadMs);
  const status = await sendFile(file, ticket, controller.signal)
    .catch(() => {
      throw new ApiError(controller.signal.aborted ? "TIMEOUT" : "NETWORK");
    })
    .finally(() => clearTimeout(timer));
  if (status < 200 || status >= 300) throw new ApiError("INTERNAL");
}

/** Makes the file the user's CV. An address takes one file once, so trying again starts with a new one */
export async function uploadResume(file: ResumeFile): Promise<Resume | null> {
  try {
    const ticket = await api("createUpload", {
      body: { purpose: "RESUME", fileName: file.name, mimeType: file.mimeType, size: file.size },
    });
    await send(file, ticket);
    const { id } = await api("completeUpload", { params: { id: ticket.id } });
    const { resume } = await api("setResume", { body: { uploadId: id } });
    return resume;
  } finally {
    forgetFile(file);
  }
}
