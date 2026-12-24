import { expect, it } from "vitest";
import { isNew } from "../seen";

it("stays new for a moment after it was first shown", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const secondsAgo = (seconds: number) => new Date(now.getTime() - seconds * 1000);
  expect(isNew(null, now)).toBe(true);
  expect(isNew(secondsAgo(5), now)).toBe(true);
  expect(isNew(secondsAgo(61), now)).toBe(false);
});
