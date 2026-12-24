import { expect, test, vi } from "vitest";
import { announce, getAnnouncement, subscribeToAnnouncements } from "../announce";

test("the same announcement twice is a change each time, so that it is spoken again", () => {
  const spoken: string[] = [];
  const stop = subscribeToAnnouncements(() => spoken.push(getAnnouncement()));
  announce("3 jobs");
  announce("3 jobs");
  announce("3 jobs");
  stop();
  expect(spoken.map((text) => text.trim())).toEqual(["3 jobs", "3 jobs", "3 jobs"]);
  expect(spoken[1]).not.toBe(spoken[0]);
  expect(spoken[2]).not.toBe(spoken[1]);
});

test("nobody is told after leaving", () => {
  const listener = vi.fn();
  subscribeToAnnouncements(listener)();
  announce("gone");
  expect(listener).not.toHaveBeenCalled();
});
