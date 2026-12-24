import { describe, expect, it } from "vitest";
import { addMonthBaku, bakuDate, lastListedDay, monthlyExpiry, oneDayExpiry } from "../job-expiry";

// Baku is UTC+4: "10:00+04:00" is 06:00Z
const baku = (s: string) => new Date(`${s}+04:00`);

describe("monthly listings (full-time / part-time)", () => {
  it("last one calendar month, to the minute, in Baku time", () => {
    expect(monthlyExpiry(baku("2026-11-03T15:30:00"))).toEqual(baku("2026-12-03T15:30:00"));
    expect(addMonthBaku(baku("2026-12-15T09:00:00"))).toEqual(baku("2027-01-15T09:00:00"));
  });

  it("use the Baku date, not the UTC one, near midnight", () => {
    // 1 November 02:00 in Baku is still 31 October in UTC
    expect(addMonthBaku(baku("2026-11-01T02:00:00"))).toEqual(baku("2026-12-01T02:00:00"));
  });

  it("end on the last day of a shorter month", () => {
    expect(addMonthBaku(baku("2026-01-31T12:00:00"))).toEqual(baku("2026-02-28T12:00:00"));
    expect(addMonthBaku(baku("2028-01-31T12:00:00"))).toEqual(baku("2028-02-29T12:00:00"));
    expect(addMonthBaku(baku("2026-10-31T23:30:00"))).toEqual(baku("2026-11-30T23:30:00"));
  });
});

describe("the last listed day of a monthly job", () => {
  it("is the day its month ends", () => {
    expect(lastListedDay(baku("2026-12-03T15:30:00"))).toBe("2026-12-03");
  });
});

describe("one-day listings", () => {
  it("last until the work starts, to the minute", () => {
    expect(oneDayExpiry(baku("2026-11-07T10:00:00"))).toEqual(baku("2026-11-07T10:00:00"));
  });

  it("show the right last day, also when the work starts at midnight in Baku", () => {
    expect(lastListedDay(oneDayExpiry(baku("2026-11-07T10:00:00")))).toBe("2026-11-07");
    expect(lastListedDay(oneDayExpiry(baku("2026-11-07T00:01:00")))).toBe("2026-11-07");
    // Listed until the last moment of the day before
    expect(lastListedDay(oneDayExpiry(baku("2026-11-07T00:00:00")))).toBe("2026-11-06");
    expect(bakuDate(baku("2026-11-07T23:59:00"))).toBe("2026-11-07");
  });
});
