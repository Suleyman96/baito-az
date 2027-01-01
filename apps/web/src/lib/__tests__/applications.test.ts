import { describe, expect, it } from "vitest";
import { applyProblem, applySchema, canViewResume, canWithdraw } from "../applications";

describe("applyProblem", () => {
  it("requires a CV for full-time jobs only", () => {
    expect(applyProblem({ employmentType: "FULL_TIME" }, false)).toBe("resumeRequired");
    expect(applyProblem({ employmentType: "FULL_TIME" }, true)).toBeNull();
    expect(applyProblem({ employmentType: "PART_TIME" }, false)).toBeNull();
    expect(applyProblem({ employmentType: "ONE_DAY" }, false)).toBeNull();
  });
});

describe("applySchema", () => {
  it("makes the message optional and limits its length", () => {
    expect(applySchema.parse({ message: "  " })).toEqual({ message: undefined });
    expect(applySchema.safeParse({ message: "x".repeat(1001) }).success).toBe(false);
  });
});

describe("canViewResume", () => {
  const resume = { ownerId: "seeker", sentTo: ["employerA"] };

  it("lets the owner, admins and employers it was sent to see it", () => {
    expect(canViewResume({ id: "seeker", role: "SEEKER" }, resume)).toBe(true);
    expect(canViewResume({ id: "admin", role: "ADMIN" }, resume)).toBe(true);
    expect(canViewResume({ id: "employerA", role: "EMPLOYER" }, resume)).toBe(true);
  });

  it("refuses everyone else, including other employers and other seekers", () => {
    expect(canViewResume(null, resume)).toBe(false);
    expect(canViewResume({ id: "employerB", role: "EMPLOYER" }, resume)).toBe(false);
    expect(canViewResume({ id: "otherSeeker", role: "SEEKER" }, resume)).toBe(false);
    // An employer id in sentTo only counts for employer accounts
    expect(canViewResume({ id: "employerA", role: "SEEKER" }, resume)).toBe(false);
  });
});

describe("canWithdraw", () => {
  const now = new Date("2026-10-20T12:00:00Z");
  const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const monthly = { status: "ACTIVE", employmentType: "PART_TIME", completedAt: null, publishedAt: null, workStart: null, durationHours: null } as const;
  const oneDay = (workStart: Date) => ({ ...monthly, employmentType: "ONE_DAY" as const, workStart });

  it("is possible until the job is completed, whatever became of its listing", () => {
    for (const status of ["NEW", "REVIEWED", "ACCEPTED"] as const) {
      for (const jobStatus of ["PENDING", "ACTIVE", "CLOSED", "REJECTED", "ARCHIVED"] as const) {
        expect(canWithdraw({ status, answeredAt: daysAgo(1), job: { ...monthly, status: jobStatus } }, now)).toBe(true);
      }
      expect(canWithdraw({ status, answeredAt: daysAgo(1), job: { ...monthly, status: "COMPLETED" } }, now)).toBe(false);
    }
  });

  it("ends for a hired person when the work began, or a week after the yes; others can always", () => {
    expect(canWithdraw({ status: "ACCEPTED", answeredAt: daysAgo(3), job: oneDay(daysAgo(-1)) }, now)).toBe(true);
    for (const old of [{ answeredAt: daysAgo(3), job: oneDay(daysAgo(0)) }, { answeredAt: daysAgo(7), job: monthly }]) {
      expect(canWithdraw({ status: "ACCEPTED", ...old }, now)).toBe(false);
      expect(canWithdraw({ status: "NEW", ...old }, now)).toBe(true);
    }
  });

  it("is not possible twice, or after a rejection", () => {
    for (const status of ["WITHDRAWN", "REJECTED"] as const) expect(canWithdraw({ status, answeredAt: now, job: monthly }, now)).toBe(false);
  });
});
