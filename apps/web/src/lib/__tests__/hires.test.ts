import { describe, expect, it } from "vitest";
import { byJob, canHire, canReview, isPast, isSettled, mergeHires, sortHires, workEnd, type Hire, type HireJob } from "../hires";

const at = (time: string) => new Date(`2026-12-${time}:00+04:00`);
const oneDay = (data: Partial<HireJob> = {}): HireJob => ({ status: "ACTIVE", employmentType: "ONE_DAY", completedAt: null, publishedAt: null, workStart: at("20T10:00"), durationHours: 5, ...data });
const monthly = (data: Partial<HireJob> = {}): HireJob => oneDay({ employmentType: "PART_TIME", workStart: null, durationHours: null, publishedAt: at("01T10:00"), ...data });
const hire = (data: Partial<Hire> = {}): Hire => ({ source: "application", id: "a", jobId: "job", workerId: "worker", employerId: "employer", hiredAt: at("18T12:00"), gone: false, job: oneDay(), ...data });

describe("isPast", () => {
  it("ends a one-day job with its last hour", () => {
    expect(isPast(hire(), at("20T14:59"))).toBe(false);
    expect(isPast(hire(), at("20T15:00"))).toBe(true);
  });

  it("ends one of unknown length with its day in Baku", () => {
    const job = oneDay({ durationHours: null });
    expect(workEnd(job)).toEqual(new Date("2026-12-20T20:00:00Z"));
    expect(isPast(hire({ job }), at("20T23:59"))).toBe(false);
  });

  it("ends other work only when it is completed or a side is gone", () => {
    for (const status of ["ACTIVE", "CLOSED", "ARCHIVED", "PENDING", "REJECTED"] as const) expect(isPast(hire({ job: monthly({ status }) }), new Date("2028-01-01"))).toBe(false);
    expect(isPast(hire({ job: monthly({ status: "COMPLETED" }) }), at("19T10:00"))).toBe(true);
    expect(isPast(hire({ job: monthly(), gone: true }), at("19T10:00"))).toBe(true);
  });

  it("keeps those hired before a new date in the past, and not those hired after", () => {
    const job = oneDay({ workStart: at("30T10:00"), publishedAt: at("25T10:00") });
    expect(isPast(hire({ job }), at("26T10:00"))).toBe(true);
    expect(isPast(hire({ job, hiredAt: at("25T11:00") }), at("26T10:00"))).toBe(false);
  });
});

describe("canReview", () => {
  it("opens when a one-day job is over, without waiting for the employer", () => {
    expect(canReview(hire(), at("20T14:59"))).toBe(false);
    expect(canReview(hire(), at("20T15:00"))).toBe(true);
  });

  it("opens a week after hiring for other work, or as soon as it is completed", () => {
    expect(canReview(hire({ job: monthly() }), at("25T11:59"))).toBe(false);
    expect(canReview(hire({ job: monthly() }), at("25T12:00"))).toBe(true);
    expect(canReview(hire({ job: monthly({ status: "COMPLETED", completedAt: at("19T10:00") }) }), at("19T10:00"))).toBe(true);
  });

  it("is open for those hired for an earlier date, and never for someone who is gone", () => {
    const job = oneDay({ workStart: at("30T10:00"), publishedAt: at("25T10:00") });
    expect(canReview(hire({ job }), at("26T10:00"))).toBe(true);
    expect(canReview(hire({ gone: true }), at("28T10:00"))).toBe(false);
  });
});

describe("isSettled and canHire", () => {
  it("a one-day hire is settled from the start of the work, and new people can be hired until its end", () => {
    expect(isSettled(hire(), at("20T09:59"))).toBe(false);
    expect(isSettled(hire(), at("20T10:00"))).toBe(true);
    expect(canHire(oneDay(), at("20T14:59"))).toBe(true);
    expect(canHire(oneDay(), at("20T15:00"))).toBe(false);
  });

  it("other work is settled when reviews open, and hires until it is completed", () => {
    expect(isSettled(hire({ job: monthly() }), at("25T11:59"))).toBe(false);
    expect(isSettled(hire({ job: monthly() }), at("25T12:00"))).toBe(true);
    expect(canHire(monthly(), at("30T12:00"))).toBe(true);
    expect(canHire(monthly({ status: "COMPLETED", completedAt: at("19T10:00") }), at("19T10:00"))).toBe(false);
  });
});

describe("mergeHires", () => {
  const offer = hire({ source: "offer", id: "o" });
  const pair = { jobId: "job", workerId: "worker" };
  const ids = (hires: Hire[]) => hires.map(({ id }) => id);

  it("has one entry per worker and job, the application first", () => {
    expect(ids(mergeHires([hire()], [offer], []))).toEqual(["a"]);
    expect(ids(mergeHires([hire()], [{ ...offer, workerId: "other" }], []))).toEqual(["a", "o"]);
  });

  it("drops an offer after a later no, not after an earlier one", () => {
    expect(mergeHires([], [offer], [{ ...pair, appliedAt: at("19T10:00"), endedAt: at("19T11:00") }])).toEqual([]);
    expect(ids(mergeHires([], [offer], [{ ...pair, appliedAt: at("10T10:00"), endedAt: at("19T11:00") }]))).toEqual(["o"]);
  });

  it("keeps an offer when the no or the withdrawal came after the work began", () => {
    expect(ids(mergeHires([], [offer], [{ ...pair, appliedAt: at("19T10:00"), endedAt: at("21T10:00") }]))).toEqual(["o"]);
  });

  it("drops an offer that was accepted when the work was over", () => {
    expect(mergeHires([], [{ ...offer, hiredAt: at("20T15:00") }], [])).toEqual([]);
    expect(mergeHires([], [{ ...offer, job: monthly({ status: "COMPLETED", completedAt: at("18T11:00") }) }], [])).toEqual([]);
  });
});

it("sorts what is ahead by date, and what is over by its end", () => {
  const soon = hire({ id: "soon", jobId: "1" });
  const later = hire({ id: "later", jobId: "2", job: oneDay({ workStart: at("21T10:00") }) });
  const steady = hire({ id: "steady", jobId: "3", job: monthly() });
  expect(sortHires([steady, later, soon], false).map(({ id }) => id)).toEqual(["soon", "later", "steady"]);
  expect(sortHires([steady, soon, later], true).map(({ id }) => id)).toEqual(["later", "soon", "steady"]);
  expect(byJob([soon, later, { ...soon, id: "second" }]).map((group) => group.map(({ id }) => id))).toEqual([["soon", "second"], ["later"]]);
});
