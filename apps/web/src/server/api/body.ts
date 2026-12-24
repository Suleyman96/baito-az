import type { ErrorCode } from "@baito/contracts";

/** Far more than any JSON body of the contract; files are sent to storage, not here */
export const MAX_BODY_BYTES = 100_000;

export type JsonBody = { ok: true; value: unknown } | { ok: false; code: Extract<ErrorCode, "TOO_LARGE" | "VALIDATION"> };

/** Reads a JSON body, giving up as soon as it is larger than allowed. The content never appears in an error. */
export async function readJson(request: Request): Promise<JsonBody> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      size += part.value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, code: "TOO_LARGE" };
      }
      chunks.push(part.value);
    }
  }
  try {
    return { ok: true, value: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
  } catch {
    return { ok: false, code: "VALIDATION" };
  }
}
