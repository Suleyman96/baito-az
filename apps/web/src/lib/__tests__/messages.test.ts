import { describe, expect, it } from "vitest";
import { lastWithoutGap, mergeMessages, messageDay, messageTime, nextPoll, type ShownMessage } from "../messages";

const message = (seq: number, text = `m${seq}`): ShownMessage => ({ seq, mine: false, text, time: "10:00", day: "Today", clientKey: null });
const texts = { today: "Bu gün", yesterday: "Dünən" };

describe("messages", () => {
  it("are joined by number, without repeats", () => {
    expect(mergeMessages([message(2), message(3)], [message(1), message(3, "again")]).map(({ text }) => text)).toEqual(["m1", "m2", "again"]);
  });

  it("are asked for from where nothing is missing", () => {
    expect(lastWithoutGap([])).toBe(0);
    expect(lastWithoutGap([4, 5, 6].map((seq) => message(seq)))).toBe(6);
    expect(lastWithoutGap([4, 5, 60, 61].map((seq) => message(seq)))).toBe(5);
  });

  it("show Baku's day and time", () => {
    const now = new Date("2027-01-01T08:00:00Z");
    expect(messageTime(new Date("2026-12-31T20:05:00Z"))).toBe("00:05");
    expect(messageDay(new Date("2026-12-31T20:05:00Z"), "az", texts, now)).toBe("Bu gün");
    expect(messageDay(new Date("2026-12-31T19:55:00Z"), "az", texts, now)).toBe("Dünən");
    expect(messageDay(new Date("2026-12-20T10:00:00Z"), "az", texts, now)).toBe("20 dekabr 2026");
    expect(messageDay(new Date("2027-01-01T10:00:00Z"), "en", texts, new Date("2027-01-10T08:00:00Z"))).toBe("January 1");
  });

  it("are asked for often in a lively conversation, less in a quiet one, and not at all when nobody is there", () => {
    const minute = 60_000;
    expect(nextPoll({ sinceMessage: 0, sinceActivity: 0 })).toBe(4000);
    expect(nextPoll({ sinceMessage: 10 * minute, sinceActivity: 1000 })).toBe(4000);
    expect(nextPoll({ sinceMessage: 2 * minute, sinceActivity: 2 * minute })).toBe(12_000);
    expect(nextPoll({ sinceMessage: 6 * minute, sinceActivity: 2 * minute })).toBe(12_000);
    expect(nextPoll({ sinceMessage: 6 * minute, sinceActivity: 6 * minute })).toBeNull();
  });
});
