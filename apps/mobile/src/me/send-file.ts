import type { UploadTicket } from "@baito/contracts";
import { File, UploadType } from "expo-file-system";

import type { ResumeFile } from "./resume-file";

/** Sends the file's bytes to the address the server gave for it. The answer is the HTTP status */
export async function sendFile({ uri }: ResumeFile, { url, method, headers }: UploadTicket, signal: AbortSignal): Promise<number> {
  const { status } = await new File(uri).upload(url, {
    httpMethod: method,
    headers,
    uploadType: UploadType.BINARY_CONTENT,
    sessionType: "foreground",
    signal,
  });
  return status;
}

/** A CV is personal: the copy the file chooser made does not stay in the app */
export function forgetFile({ uri }: ResumeFile) {
  try {
    new File(uri).delete();
  } catch {
    // Already gone; the phone also empties this folder itself
  }
}
