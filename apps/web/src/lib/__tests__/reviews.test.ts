import { describe, expect, it } from "vitest";
import type { Hire } from "../hires";
import { reviewProblem, reviewSchema, summarizeRatings } from "../reviews";

const now = new Date("2026-12-20T12:00:00Z");
const job: Hire["job"] = { status: "COMPLETED", employmentType: "PART_TIME", completedAt: now, publishedAt: null, workStart: null, durationHours: null };
const hire = (data: Partial<Hire> = {}): Hire => ({ source: "application", id: "a", jobId: "job", workerId: "worker1", employerId: "employer", hiredAt: new Date("2026-12-19T12:00:00Z"), gone: false, job, ...data });
const problem = (hires: Hire[], authorId: string, subjectId: string, jobId = "job") => reviewProblem(hires, { jobId, authorId, subjectId }, now);

describe("reviewProblem", () => {
  it("allows both directions between the employer and a hired worker, also one hired with an offer", () => {
    expect(problem([hire()], "employer", "worker1")).toBeNull();
    expect(problem([hire({ source: "offer" })], "worker1", "employer")).toBeNull();
  });

  it("waits until the work is over", () => {
    const ongoing = hire({ job: { ...job, status: "ACTIVE", completedAt: null } });
    expect(problem([ongoing], "employer", "worker1")).toBe("notCompleted");
    expect(problem([ongoing], "worker1", "employer")).toBe("notCompleted");
  });

  it("refuses outsiders, other jobs, people who are gone and oneself", () => {
    expect(problem([], "stranger", "employer")).toBe("notParticipant");
    expect(problem([hire()], "employer", "stranger")).toBe("notParticipant");
    expect(problem([hire()], "worker1", "worker2")).toBe("notParticipant");
    expect(problem([hire()], "employer", "worker1", "another job")).toBe("notParticipant");
    expect(problem([hire({ gone: true })], "employer", "worker1")).toBe("notParticipant");
    expect(problem([hire()], "employer", "employer")).toBe("selfReview");
  });
});

describe("reviewSchema", () => {
  it("accepts whole stars 1–5 and a written comment", () => {
    expect(reviewSchema.parse({ rating: "5", comment: "  Çox yaxşı işçi  " })).toEqual({ rating: 5, comment: "Çox yaxşı işçi" });
  });

  it("rejects other ratings and empty or overlong comments", () => {
    const errors = (input: object) => {
      const r = reviewSchema.safeParse(input);
      return r.success ? [] : r.error.issues.map((i) => i.message);
    };
    for (const rating of ["0", "6", "4.5", "abc", ""]) expect(errors({ rating, comment: "Yaxşı iş" })).toEqual(["ratingInvalid"]);
    expect(errors({ rating: "4", comment: "  ok " })).toEqual(["commentShort"]);
    expect(errors({ rating: "4", comment: "x".repeat(1001) })).toEqual(["commentLong"]);
  });
});

describe("summarizeRatings", () => {
  it("averages to one decimal and counts", () => {
    expect(summarizeRatings([5, 4, 5])).toEqual({ average: 4.7, count: 3 });
    expect(summarizeRatings([3])).toEqual({ average: 3, count: 1 });
    expect(summarizeRatings([])).toEqual({ average: null, count: 0 });
  });
});
