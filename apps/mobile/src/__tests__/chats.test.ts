import { lastWithoutGap, mergeMessages, messageDay, messageTime, messageWhen, newClientKey, nextPoll } from "@/chats/messages";
import { dictionaries } from "@/i18n";

const message = (seq: number, text = "") => ({ seq, mine: false, text, createdAt: "2026-12-24T14:02:00.000Z", clientKey: null });
const minute = 60_000;

describe("messages", () => {
  it("joins lists by number, and the later copy wins", () => {
    expect(mergeMessages([message(3), message(1)], [message(2), message(3, "new")])).toEqual([message(1), message(2), message(3, "new")]);
  });

  it("knows up to where nothing is missing", () => {
    expect(lastWithoutGap([])).toBe(0);
    expect(lastWithoutGap([message(4), message(5)])).toBe(5);
    expect(lastWithoutGap([message(4), message(5), message(8)])).toBe(5);
  });

  it("asks often at first, then less, then not at all", () => {
    expect(nextPoll({ sinceMessage: Infinity, sinceActivity: 0 })).toBe(4000);
    expect(nextPoll({ sinceMessage: 2 * minute, sinceActivity: 2 * minute })).toBe(12_000);
    expect(nextPoll({ sinceMessage: 6 * minute, sinceActivity: 6 * minute })).toBe(false);
  });

  it("writes days and times as they are in Azerbaijan", () => {
    const now = Date.parse("2026-12-25T21:00:00.000Z");
    // 01:00 on the 26th there
    expect(messageDay("2026-12-25T20:30:00.000Z", dictionaries.az, now)).toBe("Bu gün");
    expect(messageDay("2026-12-25T19:30:00.000Z", dictionaries.az, now)).toBe("Dünən");
    expect(messageDay("2026-12-20T10:00:00.000Z", dictionaries.az, now)).toBe("20 dekabr, bazar");
    expect(messageTime("2026-12-25T20:30:00.000Z")).toBe("00:30");
    expect(messageWhen("2026-12-25T20:30:00.000Z", dictionaries.az, now)).toBe("00:30");
    expect(messageWhen("2026-12-20T10:00:00.000Z", dictionaries.az, now)).toBe("20 dek");
  });

  it("gives every message a key that the API accepts", () => {
    const keys = Array.from({ length: 100 }, newClientKey);
    expect(new Set(keys).size).toBe(100);
    for (const key of keys) expect(key).toMatch(/^[\w-]{8,64}$/);
  });
});
