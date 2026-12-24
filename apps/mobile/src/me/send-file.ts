import type { UploadTicket } from "@baito/contracts";
import { File, UploadType } from "expo-file-system";

import type { LocalFile } from "./local-file";

/** Sends the file's bytes to the address the server gave for it. The answer is the HTTP status */
export async function sendFile(
  { uri }: LocalFile,
  { url, method, headers }: UploadTicket,
  signal: AbortSignal,
): Promise<number> {
  const { status } = await new File(uri).upload(url, {
    httpMethod: method,
    headers,
    uploadType: UploadType.BINARY_CONTENT,
    sessionType: "foreground",
    signal,
  });
  return status;
}

export const readFile = async (uri: string): Promise<Pick<LocalFile, "size" | "file">> => ({
  size: new File(uri).size,
});

/** Files are personal: the copy that was made for the app does not stay in it */
export function forgetFile({ uri }: Pick<LocalFile, "uri">) {
  try {
    new File(uri).delete();
  } catch {
    // Already gone; the phone also empties this folder itself
  }
}
