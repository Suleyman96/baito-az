import { toAzerbaijan } from "./format-job";

/** A day without a time: "2027-01-05", as the API writes it */
export type Day = string;

const dayMs = 24 * 60 * 60 * 1000;
const toDay = (date: Date): Day => date.toISOString().slice(0, 10);

/** Today in Azerbaijan, wherever the phone is */
export const today = (): Day => toDay(toAzerbaijan(Date.now()));
export const addDays = (day: Day, count: number): Day => toDay(new Date(Date.parse(day) + count * dayMs));

/** The first day of the month that is `count` months away */
export function moveMonth(day: Day, count: number): Day {
  const date = new Date(Date.parse(day));
  return toDay(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1)));
}

/** The weeks of a day's month, from Monday; null for the days of its neighbours */
export function listWeeks(day: Day): (Day | null)[][] {
  const first = moveMonth(day, 0);
  const length = (Date.parse(moveMonth(day, 1)) - Date.parse(first)) / dayMs;
  const daysBefore = (new Date(first).getUTCDay() + 6) % 7;
  const cells = Array.from({ length: Math.ceil((daysBefore + length) / 7) * 7 }, (_, index) =>
    index < daysBefore || index >= daysBefore + length ? null : addDays(first, index - daysBefore),
  );
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}
