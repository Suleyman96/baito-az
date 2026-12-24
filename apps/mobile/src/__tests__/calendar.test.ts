import { addDays, listWeeks, moveMonth } from "@/jobs/calendar";

it("counts days over the end of a month and a year", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  expect(moveMonth("2026-12-31", 1)).toBe("2027-01-01");
  expect(moveMonth("2027-01-15", -1)).toBe("2026-12-01");
});

it("lists the weeks of a month from Monday", () => {
  const weeks = listWeeks("2027-01-20");
  // 1 January 2027 is a Friday
  expect(weeks[0]).toEqual([null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03"]);
  expect(weeks.at(-1)?.[6]).toBe("2027-01-31");
  expect(weeks).toHaveLength(5);
  // Starts on a Monday and has exactly four weeks
  expect(listWeeks("2027-02-01")).toHaveLength(4);
});
