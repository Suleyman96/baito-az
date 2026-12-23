import { dictionaries } from "@/i18n";
import { filterJobs, noFilters } from "@/jobs/filter-jobs";
import { formatDate, formatDistance, formatDuration, formatPay } from "@/jobs/format-job";
import type { Job } from "@/jobs/types";

const { az, en, ja } = dictionaries;

const job: Job = {
  id: "1",
  title: "İngilis dili repetitoru",
  company: "Bilik Mərkəzi",
  category: "education",
  employmentType: "ONE_DAY",
  payMin: 45,
  payPeriod: "DAY",
  place: "Bakı, Səbail",
  distanceKm: 3.4,
  date: "2026-12-27",
  startTime: "10:00",
  endTime: "18:00",
  description: "",
  requirements: [],
};

describe("job formatting", () => {
  it("shows one amount or a range", () => {
    expect(formatPay(job)).toBe("45\u00A0₼");
    expect(formatPay({ ...job, payMax: 60 })).toBe("45–60\u00A0₼");
  });

  it("uses the language's decimal separator, and nothing without a distance", () => {
    expect(formatDistance(job, az)).toBe("3,4 km");
    expect(formatDistance(job, en)).toBe("3.4 km");
    expect(formatDistance({ ...job, distanceKm: undefined }, az)).toBeNull();
  });

  it("counts hours, also past midnight", () => {
    expect(formatDuration(job, az)).toBe("8 saat");
    expect(formatDuration({ ...job, startTime: "17:00", endTime: "00:00" }, az)).toBe("7 saat");
    expect(formatDuration({ ...job, startTime: "09:00", endTime: "13:30" }, en)).toBe("4.5 h");
    expect(formatDuration({ ...job, employmentType: "PART_TIME" }, az)).toBe("8 saat/gün");
    expect(formatDuration({ ...job, endTime: undefined }, az)).toBeNull();
  });

  it("writes dates in each language", () => {
    expect(formatDate("2026-12-27", az)).toMatchObject({ short: "27 dek", long: "27 dekabr, bazar" });
    expect(formatDate("2026-12-27", ja)).toMatchObject({ short: "12月27日", long: "12月27日（日）" });
  });
});

describe("filterJobs", () => {
  const search = (query: string) => filterJobs([job], { ...noFilters, query });

  it("finds words in any order in the title, company and place", () => {
    expect(search("səbail repetitor")).toHaveLength(1);
    expect(search("kuryer")).toHaveLength(0);
  });

  it("treats the dotted and dotless i as the same letter", () => {
    expect(search("ingilis")).toHaveLength(1);
    expect(search("BAKI")).toHaveLength(1);
    expect(search("baki")).toHaveLength(1);
  });

  it("filters by category and employment type", () => {
    expect(filterJobs([job], { ...noFilters, category: "education" })).toHaveLength(1);
    expect(filterJobs([job], { ...noFilters, category: "sales" })).toHaveLength(0);
    expect(filterJobs([job], { ...noFilters, employmentType: "FULL_TIME" })).toHaveLength(0);
  });
});
