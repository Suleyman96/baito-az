/** What a client needs to send one file straight to storage: one request with this method, these headers and the file as its body */
export type UploadTarget = { url: string; method: "PUT"; headers: Record<string, string> };

export type UploadRules = {
  /** Its extension decides the type storage gives the file */
  key: string;
  contentType: string;
  maxBytes: number;
  expiresAt: Date;
};

export type StoredFile = { body: ReadableStream<Uint8Array>; size: number };

/**
 * Private object storage. Files are read only through this server, which checks who may; the address of
 * createUploadTarget is the only thing a client ever gets. Keys are made in services/files.ts.
 */
export interface FileStorage {
  /** An address that takes one file, once: never over an existing one, over the size limit or after its end */
  createUploadTarget(rules: UploadRules): Promise<UploadTarget>;
  /** null when there is no such file. `fresh` skips storage's own cache: for a file that arrived just now */
  read(key: string, options?: { fresh?: boolean }): Promise<StoredFile | null>;
  /** Fails when the file exists, unless `overwrite` */
  write(key: string, data: Uint8Array, contentType: string, options?: { overwrite?: boolean }): Promise<void>;
  /** Files that do not exist are skipped */
  remove(keys: string[]): Promise<void>;
}

/** The whole stream, or null as soon as it is longer than allowed. */
export async function readAtMost(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
