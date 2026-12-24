import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { localStorage, receiveLocalUpload } from "../local";

vi.mock("server-only", () => ({}));

let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "baito-files-"));
  vi.stubEnv("LOCAL_FILES_DIR", folder);
});
afterAll(() => rm(folder, { recursive: true }));

const bytes = (length: number) => new Uint8Array(length).fill(7);
let next = 0;
async function target({ maxBytes = 10, lifetime = 60_000 } = {}) {
  const key = `incoming/file-${++next}.pdf`;
  return { key, ...(await localStorage.createUploadTarget({ key, contentType: "application/pdf", maxBytes, expiresAt: new Date(Date.now() + lifetime) })) };
}
const put = async (url: string, key: string, data: Uint8Array<ArrayBuffer>) => (await receiveLocalUpload(new Request(url, { method: "PUT", body: data }), key)).status;
const read = async (key: string) => {
  const file = await localStorage.read(key);
  return file && new Uint8Array(await new Response(file.body).arrayBuffer());
};

describe("local file storage", () => {
  it("takes one file at a signed address, once", async () => {
    const { url, key, method, headers } = await target();
    expect([method, headers]).toEqual(["PUT", { "Content-Type": "application/pdf" }]);
    expect(await put(url, key, bytes(10))).toBe(200);
    expect(await read(key)).toEqual(bytes(10));
    expect(await put(url, key, bytes(3))).toBe(400);
    expect(await read(key)).toEqual(bytes(10));
  });

  it("refuses a file over the limit", async () => {
    const { url, key } = await target();
    expect(await put(url, key, bytes(11))).toBe(413);
    expect(await read(key)).toBeNull();
  });

  it("refuses an address that has ended, was changed or belongs to another file", async () => {
    const ended = await target({ lifetime: -1 });
    expect(await put(ended.url, ended.key, bytes(1))).toBe(403);
    const { url, key } = await target();
    expect(await put(url.replace("max=10", "max=99"), key, bytes(1))).toBe(403);
    expect(await put(url.replace(/expires=\d/, "expires=9"), key, bytes(1))).toBe(403);
    expect(await put(url.replace(/signature=.*/, ""), key, bytes(1))).toBe(403);
    expect(await put(url, "incoming/other.pdf", bytes(1))).toBe(403);
    expect(await read("incoming/other.pdf")).toBeNull();
  });

  it("never leaves its folder", async () => {
    for (const key of ["../secret.pdf", "files/../../x.pdf", "/etc/hosts", "files/a/b.pdf"]) await expect(localStorage.read(key)).rejects.toThrow("Not a storage key");
  });

  it("writes over a file only when told to, and deletes what is there", async () => {
    const key = "files/a.pdf";
    await localStorage.write(key, bytes(1), "application/pdf");
    await expect(localStorage.write(key, bytes(2), "application/pdf")).rejects.toThrow();
    await localStorage.write(key, bytes(2), "application/pdf", { overwrite: true });
    expect(await read(key)).toEqual(bytes(2));
    await localStorage.remove([key, "files/missing.pdf"]);
    expect(await readdir(join(folder, "files"))).toEqual([]);
  });
});
