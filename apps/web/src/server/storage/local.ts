import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { appUrl } from "@/lib/notification-email";
import { readAtMost, type FileStorage } from "./types";

// Files in a folder of this computer, for development and tests, with the same rules as the real store: a signed
// address that ends, takes one file once and refuses more bytes than allowed, and no reading without the server.
// choose.ts keeps it out of production.

const folder = () => process.env.LOCAL_FILES_DIR || join(/* turbopackIgnore: true */ process.cwd(), ".local-files");

/** Keys are made by the server, but this one also gets them from an address */
const KEY = /^[a-z]+\/[A-Za-z0-9-]+\.[a-z]+$/;
function pathOf(key: string) {
  if (!KEY.test(key)) throw new Error("Not a storage key");
  return join(/* turbopackIgnore: true */ folder(), key);
}
const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";
const isExisting = (error: unknown) => (error as NodeJS.ErrnoException).code === "EEXIST";

// New with every start of the server; kept across reloads of this file while developing
const shared = globalThis as unknown as { localFilesSecret?: Buffer };
const secret = () => (shared.localFilesSecret ??= randomBytes(32));
const sign = (key: string, maxBytes: string, expires: string) => createHmac("sha256", secret()).update([key, maxBytes, expires].join("\n")).digest();

export const localStorage: FileStorage = {
  async createUploadTarget({ key, contentType, maxBytes, expiresAt }) {
    const [max, expires] = [String(maxBytes), String(expiresAt.getTime())];
    const query = new URLSearchParams({ max, expires, signature: sign(key, max, expires).toString("base64url") });
    return { url: `${appUrl()}/api/local-files/${key}?${query}`, method: "PUT", headers: { "Content-Type": contentType } };
  },

  async read(key) {
    try {
      const data = await readFile(pathOf(key));
      return { body: new Blob([data]).stream(), size: data.byteLength };
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  },

  async write(key, data, _contentType, { overwrite = false } = {}) {
    const path = pathOf(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data, { flag: overwrite ? "w" : "wx" });
  },

  async remove(keys) {
    await Promise.all(keys.map((key) => rm(pathOf(key), { force: true })));
  },
};

const refuse = (status: number, message: string) => Response.json({ error: { message } }, { status, headers: { "Cache-Control": "no-store" } });

/** The storage's side of an upload: PUT to an address from createUploadTarget. */
export async function receiveLocalUpload(request: Request, key: string): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const [max, expires, signature] = ["max", "expires", "signature"].map((name) => query.get(name) ?? "");
  const given = Buffer.from(signature, "base64url");
  const expected = sign(key, max, expires);
  if (!KEY.test(key) || given.length !== expected.length || !timingSafeEqual(given, expected)) return refuse(403, "Invalid signature");
  if (Number(expires) <= Date.now()) return refuse(403, "The address has expired");

  const data = request.body ? await readAtMost(request.body, Number(max)) : new Uint8Array();
  if (!data) return refuse(413, "The file is too large");
  try {
    await localStorage.write(key, data, "");
  } catch (error) {
    if (isExisting(error)) return refuse(400, "This file already exists");
    throw error;
  }
  return Response.json({ size: data.byteLength }, { headers: { "Cache-Control": "no-store" } });
}
