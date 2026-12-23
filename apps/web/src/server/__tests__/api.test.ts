import { describe, expect, it } from "vitest";
import { isOutdated } from "../api/app-version";
import { MAX_BODY_BYTES, readJson } from "../api/body";
import { dataResponse, errorResponse } from "../api/responses";
import { describeError } from "../log";

describe("isOutdated", () => {
  const oldest = { ios: "1.10.0", android: "2.0.0" };
  const check = (version?: string, platform?: string) =>
    isOutdated(new Headers({ ...(version ? { "X-App-Version": version } : {}), ...(platform ? { "X-App-Platform": platform } : {}) }), oldest);

  it("compares the parts as numbers, per platform", () => {
    expect(check("1.9.9", "ios")).toBe(true);
    expect(check("1.10.0", "ios")).toBe(false);
    expect(check("2.0.0", "ios")).toBe(false);
    expect(check("1.10.0", "android")).toBe(true);
  });

  it("lets requests without readable version headers through", () => {
    expect([check(), check("0.1.0"), check("0.1", "ios"), check("0.1.0", "constructor")]).toEqual([false, false, false, false]);
  });
});

describe("readJson", () => {
  const read = (body?: string) => readJson(new Request("http://test", { method: "POST", body }));

  it("reads JSON and refuses anything else", async () => {
    expect(await read('{"a":"ə"}')).toEqual({ ok: true, value: { a: "ə" } });
    expect(await read("password=1")).toEqual({ ok: false, code: "VALIDATION" });
    expect(await read()).toEqual({ ok: false, code: "VALIDATION" });
  });

  it("refuses a body that is too large", async () => {
    expect(await read(JSON.stringify("a".repeat(MAX_BODY_BYTES)))).toEqual({ ok: false, code: "TOO_LARGE" });
  });
});

describe("responses", () => {
  it("are never cached unless said otherwise", async () => {
    expect(dataResponse({}, 200).headers.get("cache-control")).toBe("no-store");
    expect(dataResponse(undefined, 204).body).toBeNull();
    const error = errorResponse({ code: "RATE_LIMITED", fields: { form: "tooManyAttempts" }, retryAfterSeconds: 60 }, "id-1");
    expect([error.status, error.headers.get("retry-after"), error.headers.get("cache-control")]).toEqual([429, "60", "no-store"]);
    expect(await error.json()).toEqual({ error: { code: "RATE_LIMITED", fields: { form: "tooManyAttempts" }, requestId: "id-1" } });
  });
});

describe("describeError", () => {
  it("leaves out a database error's message, which can hold values", () => {
    const error = Object.assign(new Error("Invalid value secret@example.az"), { name: "PrismaClientKnownRequestError", code: "P2002" });
    expect(describeError(error)).toContain("PrismaClientKnownRequestError P2002");
    expect(describeError(error)).not.toContain("secret");
    expect(describeError(new Error("plain"))).toContain("Error: plain");
  });
});
