import "server-only";
import { del, get, issueSignedToken, presignUrl, put } from "@vercel/blob";
import type { FileStorage } from "./types";

// Vercel Blob, private store. The SDK finds its credentials itself: on Vercel the project's own short-lived token
// with BLOB_STORE_ID, elsewhere BLOB_READ_WRITE_TOKEN.

const access = "private";
/** The SDK repeats failed requests for minutes; nobody waits that long */
const timeout = () => AbortSignal.timeout(30_000);

export const blobStorage: FileStorage = {
  async createUploadTarget({ key, contentType, maxBytes, expiresAt }) {
    const rules = { pathname: key, allowedContentTypes: [contentType], maximumSizeInBytes: maxBytes, validUntil: expiresAt.getTime() };
    const token = await issueSignedToken({ ...rules, operations: ["put"], abortSignal: timeout() });
    const { presignedUrl } = await presignUrl(token, { ...rules, operation: "put", access, addRandomSuffix: false, allowOverwrite: false });
    return { url: presignedUrl, method: "PUT", headers: { "Content-Type": contentType } };
  },

  async read(key, { fresh = false } = {}) {
    const file = await get(key, { access, useCache: !fresh });
    return file?.statusCode === 200 ? { body: file.stream, size: file.blob.size } : null;
  },

  async write(key, data, contentType, { overwrite = false } = {}) {
    await put(key, Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
      access, contentType, addRandomSuffix: false, allowOverwrite: overwrite, abortSignal: timeout(),
    });
  },

  async remove(keys) {
    if (keys.length > 0) await del(keys, { abortSignal: timeout() });
  },
};
