import { afterEach, describe, expect, it, vi } from "vitest";
import { openCursor, sealCursor } from "../services/cursor";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllEnvs());

describe("encrypted cursors", () => {
  it("come back as they were, and do not show their content", () => {
    vi.stubEnv("CURSOR_SECRET", "a secret for this test");
    const cursor = sealCursor(["job1", 5, 41.63, null]);
    expect(openCursor(cursor)).toEqual(["job1", 5, 41.63, null]);
    expect(Buffer.from(cursor, "base64url").toString("latin1")).not.toContain("job1");
    // Two users at the same place do not get the same cursor
    expect(sealCursor(["job1", 5, 41.63, null])).not.toBe(cursor);
    // Fits the contract even with the longest id
    expect(sealCursor(["x".repeat(64), Date.now(), 41.123456789012345, 46.123456789012345]).length).toBeLessThan(500);
  });

  it("are refused when changed, made up or made with another secret", () => {
    const cursor = sealCursor("content");
    const changed = Buffer.from(cursor, "base64url");
    changed[changed.length - 1] ^= 1;
    for (const wrong of ["", "abc", "x".repeat(200), changed.toString("base64url"), cursor.slice(0, -4)]) expect(openCursor(wrong)).toBeUndefined();
    vi.stubEnv("CURSOR_SECRET", "another secret");
    expect(openCursor(cursor)).toBeUndefined();
  });
});
