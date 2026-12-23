import type { UploadTicket } from "@baito/contracts";

import type { ResumeFile } from "./resume-file";

/** For the quick look in a browser. The website's own address goes through Metro, like every request to the API */
export async function sendFile({ file }: ResumeFile, { url, method, headers }: UploadTicket, signal: AbortSignal): Promise<number> {
  const { pathname, search } = new URL(url);
  const address = pathname.startsWith("/api/") ? pathname + search : url;
  const { status } = await fetch(address, { method, headers, body: file, signal, credentials: "omit" });
  return status;
}

export const forgetFile = () => undefined;
