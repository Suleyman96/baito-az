import type { UploadTicket } from "@baito/contracts";

import type { LocalFile } from "./local-file";

/** For the quick look in a browser. The website's own address goes through Metro, like every request to the API */
export async function sendFile(
  { file }: LocalFile,
  { url, method, headers }: UploadTicket,
  signal: AbortSignal,
): Promise<number> {
  const { pathname, search } = new URL(url);
  const address = pathname.startsWith("/api/") ? pathname + search : url;
  const { status } = await fetch(address, { method, headers, body: file, signal, credentials: "omit" });
  return status;
}

export async function readFile(uri: string): Promise<Pick<LocalFile, "size" | "file">> {
  const file = await (await fetch(uri)).blob();
  return { size: file.size, file };
}

export const forgetFile = (_file: Pick<LocalFile, "uri">) => undefined;
