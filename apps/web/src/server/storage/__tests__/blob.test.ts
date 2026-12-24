import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blobStorage } from "../blob";

vi.mock("server-only", () => ({}));

// The real SDK, with only the network replaced: shows what is asked of Vercel, not how Vercel answers

const calls: { url: string; init: RequestInit }[] = [];
let answer: () => Response;
beforeEach(() => {
  calls.length = 0;
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_teststore_secret");
  vi.stubGlobal("fetch", async (url: unknown, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    return answer();
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Vercel Blob storage", () => {
  it("asks for an address that takes one file of one type and size, for a short time", async () => {
    const validUntil = Date.now() + 60_000;
    const scope = { storeId: "teststore", pathname: "incoming/a.pdf", operations: ["put"], validUntil, allowedContentTypes: ["application/pdf"], maximumSizeInBytes: 5 };
    answer = () => Response.json({ delegationToken: `${Buffer.from(JSON.stringify(scope)).toString("base64url")}.signed`, clientSigningToken: "signing", validUntil });
    const { url, method, headers } = await blobStorage.createUploadTarget({ key: "incoming/a.pdf", contentType: "application/pdf", maxBytes: 5, expiresAt: new Date(validUntil) });
    const asked = JSON.parse(String(calls[0].init.body));
    expect(asked).toMatchObject({ pathname: "incoming/a.pdf", operations: ["put"], allowedContentTypes: ["application/pdf"], maximumSizeInBytes: 5, validUntil });
    expect([method, headers]).toEqual(["PUT", { "Content-Type": "application/pdf" }]);
    const query = new URL(url).searchParams;
    expect(query.get("pathname")).toBe("incoming/a.pdf");
    expect(query.get("vercel-blob-allow-overwrite") ?? "false").toBe("false");
    // Our own secret stays on the server
    expect(url).not.toContain("secret");
  });

  it("reads privately and past the cache when asked, and gives null for a missing file", async () => {
    answer = () => new Response("abc", { headers: { "content-type": "application/pdf", "content-length": "3", "last-modified": new Date().toUTCString() } });
    const file = await blobStorage.read("files/a.pdf", { fresh: true });
    expect([file?.size, await new Response(file?.body).text()]).toEqual([3, "abc"]);
    expect(calls[0].url).toContain("teststore.private.blob.vercel-storage.com/files/a.pdf");
    expect(new Headers(calls[0].init.headers).get("authorization")).toContain("Bearer ");
    answer = () => new Response("", { status: 404 });
    expect(await blobStorage.read("files/a.pdf")).toBeNull();
  });

  it("asks nothing when there is nothing to delete", async () => {
    await blobStorage.remove([]);
    expect(calls).toEqual([]);
  });
});
