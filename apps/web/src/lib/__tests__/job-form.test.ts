import { describe, expect, it } from "vitest";
import { jobToFormValues, parseJobForm, parseWorkplace } from "../job-form";

// 2026-10-11 12:00 in Baku
const now = new Date("2026-10-11T08:00:00Z");

const base = {
  title: "Həyət təmizləmə işi",
  description: "Böyük həyətin yarpaqlardan təmizlənməsi.",
  categoryId: "10",
  locationId: "3",
  contactPhone: "050 123 45 67",
};

describe("parseJobForm", () => {
  it("accepts a one-day job and reads the time as Baku time", () => {
    const result = parseJobForm(
      { ...base, employmentType: "ONE_DAY", workDate: "2026-10-15", startTime: "10:00", durationHours: "5", workersNeeded: "2", payAmount: "40", payPeriod: "JOB", salaryMin: "junk" },
      now,
    );
    expect(result).toEqual({
      success: true,
      data: expect.objectContaining({
        employmentType: "ONE_DAY",
        workStart: new Date("2026-10-15T06:00:00Z"),
        durationHours: 5,
        workersNeeded: 2,
        salaryMin: 40,
        salaryMax: null,
        payPeriod: "JOB",
        contactPhone: "+994501234567",
      }),
    });
  });

  it("defaults to one worker and allows hourly pay or no pay amount", () => {
    const hourly = parseJobForm({ ...base, employmentType: "ONE_DAY", workDate: "2026-10-15", startTime: "10:00", durationHours: "5", payAmount: "8", payPeriod: "HOUR" }, now);
    expect(hourly.success && hourly.data).toMatchObject({ workersNeeded: 1, salaryMin: 8, payPeriod: "HOUR" });
    const negotiable = parseJobForm({ ...base, employmentType: "ONE_DAY", workDate: "2026-10-15", startTime: "10:00", durationHours: "5", payAmount: "" }, now);
    expect(negotiable.success && negotiable.data.salaryMin).toBeNull();
  });

  it("rejects one-day jobs in the past, too far ahead, or without date and duration", () => {
    const errors = (extra: object) => {
      const r = parseJobForm({ ...base, employmentType: "ONE_DAY", durationHours: "5", ...extra }, now);
      return r.success ? {} : r.errors;
    };
    expect(errors({ workDate: "2026-10-11", startTime: "11:00" })).toEqual({ workDate: "dateInPast" });
    expect(errors({ workDate: "2027-03-01", startTime: "10:00" })).toEqual({ workDate: "dateTooFar" });
    expect(errors({ workDate: "", startTime: "", durationHours: "" })).toEqual({ workDate: "dateRequired", durationHours: "durationInvalid" });
    expect(errors({ workDate: "2026-10-15", startTime: "10:00", durationHours: "30" })).toEqual({ durationHours: "durationInvalid" });
  });

  it("lists a one-day job until its start, which may be minutes away or at midnight in Baku", () => {
    const start = (workDate: string, startTime: string, extra = {}) => {
      const r = parseJobForm({ ...base, employmentType: "ONE_DAY", durationHours: "5", workDate, startTime, ...extra }, now);
      return r.success ? [r.data.workStart, r.data.expiresAt] : r.errors;
    };
    const both = (moment: string) => [new Date(moment), new Date(moment)];
    expect(start("2026-10-11", "12:00")).toEqual({ workDate: "dateInPast" });
    expect(start("2026-10-11", "12:01")).toEqual(both("2026-10-11T08:01:00Z"));
    expect(start("2026-10-12", "00:00")).toEqual(both("2026-10-11T20:00:00Z"));
    // An older page may still send an end date
    expect(start("2026-10-15", "10:00", { endDate: "2026-10-20" })).toEqual(both("2026-10-15T06:00:00Z"));
  });

  it("accepts a monthly job and ignores one-day fields", () => {
    const result = parseJobForm({ ...base, employmentType: "FULL_TIME", salaryMin: "400", salaryMax: "", workDate: "nonsense", durationHours: "99" }, now);
    expect(result).toEqual({
      success: true,
      data: expect.objectContaining({ employmentType: "FULL_TIME", salaryMin: 400, salaryMax: null, payPeriod: "MONTH", workStart: null, durationHours: null }),
    });
  });

  it("lets full-time and part-time jobs be paid per hour", () => {
    const hourly = parseJobForm({ ...base, employmentType: "PART_TIME", salaryMin: "5", salaryMax: "7", salaryPeriod: "HOUR", payPeriod: "JOB" }, now);
    expect(hourly.success && hourly.data).toMatchObject({ salaryMin: 5, salaryMax: 7, payPeriod: "HOUR" });
    const monthly = parseJobForm({ ...base, employmentType: "FULL_TIME", salaryMin: "500" }, now);
    expect(monthly.success && monthly.data.payPeriod).toBe("MONTH");
  });

  it("reports missing fields and a reversed salary range", () => {
    const result = parseJobForm({ employmentType: "PART_TIME", title: "", description: "qısa", categoryId: "", locationId: "", contactPhone: "123", salaryMin: "500", salaryMax: "300" }, now);
    expect(result.success ? {} : result.errors).toEqual({
      title: "titleRequired",
      description: "descriptionRequired",
      categoryId: "categoryRequired",
      locationId: "locationRequired",
      contactPhone: "phoneInvalid",
    });
    const range = parseJobForm({ ...base, employmentType: "PART_TIME", salaryMin: "500", salaryMax: "300" }, now);
    expect(range.success ? {} : range.errors).toEqual({ salaryMax: "salaryRange" });
  });
});

describe("how applicants reach the employer", () => {
  const partTime = { ...base, employmentType: "PART_TIME" };
  const contactOf = (input: Record<string, unknown>) => {
    const result = parseJobForm({ ...partTime, ...input }, now);
    return result.success ? [result.data.contactMethod, result.data.contactPhone] : result.errors;
  };

  it("is a phone unless chosen otherwise", () => {
    for (const contactMethod of [undefined, "", "EMAIL", "PHONE"]) expect(contactOf({ contactMethod })).toEqual(["PHONE", "+994501234567"]);
    expect(contactOf({ contactMethod: "WHATSAPP" })).toEqual(["WHATSAPP", "+994501234567"]);
  });

  it("needs a number, except for applications only, which ignores one", () => {
    for (const contactMethod of ["PHONE", "WHATSAPP"]) {
      for (const contactPhone of [undefined, null, "", "123"]) expect(contactOf({ contactMethod, contactPhone })).toEqual({ contactPhone: "phoneInvalid" });
    }
    for (const contactPhone of [undefined, "", "123", "050 123 45 67"]) expect(contactOf({ contactMethod: "SITE_ONLY", contactPhone })).toEqual(["SITE_ONLY", null]);
  });

  it("round-trips through the edit form, also in a copy", () => {
    for (const contactMethod of ["PHONE", "WHATSAPP", "SITE_ONLY"]) {
      const parsed = parseJobForm({ ...partTime, contactMethod }, now);
      if (!parsed.success) throw new Error("fixture should be valid");
      for (const copy of [false, true]) expect(parseJobForm(jobToFormValues({ ...parsed.data, location: { district: { slug: "qax" } } }, { copy }), now)).toEqual(parsed);
    }
  });
});

describe("jobToFormValues", () => {
  const oneDayInput = { ...base, employmentType: "ONE_DAY", workDate: "2026-10-15", startTime: "09:30", durationHours: "5", workersNeeded: "2", payAmount: "8", payPeriod: "HOUR" };

  it("round-trips a one-day job through the form", () => {
    const parsed = parseJobForm(oneDayInput, now);
    if (!parsed.success) throw new Error("fixture should be valid");
    const values = jobToFormValues({ ...parsed.data, location: { district: { slug: "zaqatala" } } });
    expect(values).toMatchObject({ workDate: "2026-10-15", startTime: "09:30", payAmount: "8", payPeriod: "HOUR", district: "zaqatala", contactPhone: "+994501234567" });
    expect(parseJobForm(values, now)).toEqual(parsed);
  });

  it("clears the date when copying a one-day job", () => {
    const parsed = parseJobForm(oneDayInput, now);
    if (!parsed.success) throw new Error("fixture should be valid");
    expect(jobToFormValues({ ...parsed.data, location: { district: { slug: "zaqatala" } } }, { copy: true }).workDate).toBe("");
  });

  it("keeps an hourly salary range of a part-time job", () => {
    const parsed = parseJobForm({ ...base, employmentType: "PART_TIME", salaryMin: "5", salaryMax: "7", salaryPeriod: "HOUR" }, now);
    if (!parsed.success) throw new Error("fixture should be valid");
    expect(jobToFormValues({ ...parsed.data, location: { district: { slug: "qax" } } })).toMatchObject({ salaryMin: "5", salaryMax: "7", salaryPeriod: "HOUR" });
  });
});

describe("where the work is on the map", () => {
  it("reads the choice, and needs a valid pin only for a pin", () => {
    expect(parseWorkplace({})).toEqual({});
    expect(parseWorkplace({ workplace: "PLACE", latitude: "41.6", longitude: "46.6" })).toEqual({ workplace: {} });
    expect(parseWorkplace({ workplace: "COMPANY" })).toEqual({ workplace: { workIsAtCompany: true } });
    expect(parseWorkplace({ workplace: "PIN", latitude: "41.627431", longitude: "46.636829" })).toEqual({ workplace: { pin: { latitude: 41.627431, longitude: 46.636829 } } });
    for (const [latitude, longitude] of [["", ""], ["41.6", ""], ["91", "46"], ["north", "46"], ["41", "Infinity"]]) {
      expect(parseWorkplace({ workplace: "PIN", latitude, longitude })).toEqual({ error: "pinRequired" });
    }
  });

  it("is kept when a job is edited or copied, except a company's rounded pin in a copy", () => {
    const parsed = parseJobForm({ ...base, employmentType: "PART_TIME" }, now);
    if (!parsed.success) throw new Error("fixture should be valid");
    const job = (nameKey: string | null, geoExact: boolean) => ({ ...parsed.data, location: { district: { slug: "qax" } }, latitude: 41.63, longitude: 46.64, geoSource: "PIN" as const, geoExact, company: { nameKey } });
    const pin = { workplace: "PIN", latitude: "41.63", longitude: "46.64" };
    expect(jobToFormValues(job("shop", false))).toMatchObject(pin);
    expect(jobToFormValues(job("shop", true), { copy: true })).toMatchObject(pin);
    expect(jobToFormValues(job(null, false), { copy: true })).toMatchObject(pin);
    const copy = jobToFormValues(job("shop", false), { copy: true });
    expect(copy.workplace).toBe("PLACE");
    expect(copy).not.toHaveProperty("latitude");
    expect(jobToFormValues({ ...job("shop", true), geoSource: "COMPANY" })).toMatchObject({ workplace: "COMPANY" });
  });
});

describe("daily pay", () => {
  it("accepts a daily rate for monthly-type jobs and for one-day jobs", () => {
    const partTime = parseJobForm({ ...base, employmentType: "PART_TIME", salaryMin: "25", salaryMax: "30", salaryPeriod: "DAY" }, now);
    expect(partTime.success && partTime.data).toMatchObject({ payPeriod: "DAY", salaryMin: 25, salaryMax: 30 });
    const oneDay = parseJobForm({ ...base, employmentType: "ONE_DAY", workDate: "2026-10-15", startTime: "09:00", durationHours: "8", payAmount: "35", payPeriod: "DAY" }, now);
    expect(oneDay.success && oneDay.data).toMatchObject({ payPeriod: "DAY", salaryMin: 35 });
  });

  it("round-trips a daily rate through the edit form", () => {
    const parsed = parseJobForm({ ...base, employmentType: "FULL_TIME", salaryMin: "20", salaryPeriod: "DAY" }, now);
    if (!parsed.success) throw new Error("fixture should be valid");
    expect(jobToFormValues({ ...parsed.data, location: { district: { slug: "qax" } } })).toMatchObject({ salaryMin: "20", salaryPeriod: "DAY" });
  });
});

describe("amounts and texts", () => {
  const oneDay = { ...base, employmentType: "ONE_DAY", workDate: "2026-10-15", startTime: "09:30", durationHours: "5", payPeriod: "HOUR" };

  it("accepts pay with up to 2 decimals, with a comma or a dot", () => {
    const hourly = parseJobForm({ ...oneDay, payAmount: "3,50" }, now);
    expect(hourly.success && hourly.data.salaryMin).toBe(3.5);
    const monthly = parseJobForm({ ...base, salaryMin: "450.5", salaryMax: "600" }, now);
    expect(monthly.success && [monthly.data.salaryMin, monthly.data.salaryMax]).toEqual([450.5, 600]);
  });

  it("refuses zero, negative, 3-decimal and non-numeric pay", () => {
    for (const payAmount of ["0", "-5", "3.555", "üç"]) {
      const result = parseJobForm({ ...oneDay, payAmount }, now);
      expect(result.success ? null : result.errors.payAmount).toBe("salaryInvalid");
    }
  });

  it("wants a letter in the title, and cleans the description", () => {
    const digits = parseJobForm({ ...base, title: "12345" }, now);
    expect(digits.success ? null : digits.errors.title).toBe("titleRequired");
    const cleaned = parseJobForm({ ...base, title: "  Satış   məsləhətçisi ", description: "Mağazada iş.\u0000 Növbəli\r\nqrafik." }, now);
    expect(cleaned.success && [cleaned.data.title, cleaned.data.description]).toEqual(["Satış məsləhətçisi", "Mağazada iş. Növbəli\nqrafik."]);
  });

  it("takes optional requirements, one per line, up to 2000 characters", () => {
    const of = (requirements?: string) => {
      const result = parseJobForm({ ...base, ...(requirements === undefined ? {} : { requirements }) }, now);
      return result.success ? result.data.requirements : result.errors;
    };
    expect(of()).toBeNull();
    expect(of("  \n ")).toBeNull();
    expect(of(" Sürücülük vəsiqəsi\r\nAlət\u0000 ")).toBe("Sürücülük vəsiqəsi\nAlət");
    expect(of("x".repeat(2000))).toHaveLength(2000);
    expect(of("x".repeat(2001))).toEqual({ requirements: "requirementsLong" });
  });
});
