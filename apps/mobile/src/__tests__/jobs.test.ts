import type { JobCard } from "@baito/contracts";
import { jobsQuerySchema } from "@baito/contracts";
import { examples } from "@baito/contracts/examples";

import { foldForSearch } from "@/components/option-list";
import { dictionaries } from "@/i18n";
import { categoryLook } from "@/jobs/categories";
import { formatDate, formatDistance, formatFileSize, formatHours, formatPay, formatPlace, formatWalk, isWithinDays } from "@/jobs/format-job";
import { changeFilters, countFilters, noFilters, readSearchParams, toJobsQuery, type JobFilters } from "@/jobs/job-filters";
import { forgetSearch, recentSearches, rememberSearch } from "@/jobs/recent-searches";

const { az, en, ja } = dictionaries;
const [salesJob, yardJob, waiterJob] = examples.getJobs.items as [JobCard, JobCard, JobCard];

describe("job formatting", () => {
  const pay = (min: number | null, max: number | null) => ({ ...salesJob, pay: { min, max, period: "MONTH" as const } });

  it("shows an amount, a range, a limit or an agreement", () => {
    expect(formatPay(pay(450, 600), az)).toBe("450–600\u00A0₼");
    expect(formatPay(pay(450, 450), az)).toBe("450\u00A0₼");
    expect(formatPay(pay(450, null), az)).toBe("450\u00A0₼-dan");
    expect(formatPay(pay(null, 600), en)).toBe("Up to 600\u00A0₼");
    expect(formatPay(pay(null, null), az)).toBe("Razılaşma ilə");
  });

  it("shows a one-day job's exact amount, and decimals in the language's way", () => {
    expect(formatPay(yardJob, az)).toBe("40\u00A0₼");
    expect(formatPay({ ...yardJob, pay: { min: 3.5, max: null, period: "HOUR" } }, az)).toBe("3,50\u00A0₼");
    expect(formatPay({ ...yardJob, pay: { min: 3.5, max: null, period: "HOUR" } }, en)).toBe("3.50\u00A0₼");
  });

  it("rounds distances, and marks a place that is not exact", () => {
    expect(formatDistance(salesJob, az)).toBe("640 m");
    expect(formatDistance({ ...salesJob, distanceMeters: 990 }, az)).toBe("1 km");
    expect(formatDistance(yardJob, az)).toBe("≈ 2,6 km");
    expect(formatDistance(waiterJob, en)).toBe("65 km");
    expect(formatDistance({ ...salesJob, distanceMeters: null }, az)).toBeNull();
  });

  it("shows work time in Azerbaijan, whatever the phone's time zone", () => {
    const night = { ...yardJob, workStart: "2026-12-26T21:30:00.000Z", durationHours: 5 };
    expect(formatHours(yardJob)).toBe("09:00–14:00");
    expect(formatHours(night)).toBe("01:30–06:30");
    expect(formatDate(night.workStart, az)).toMatchObject({ short: "27 dek", long: "27 dekabr, bazar" });
    expect(formatDate(night.workStart, ja)).toMatchObject({ short: "12月27日", long: "12月27日（日）" });
  });

  it("names the place once", () => {
    const district = () => "Zaqatala";
    expect(formatPlace(yardJob, district)).toBe("Car, Zaqatala");
    expect(formatPlace(salesJob, district)).toBe("Zaqatala şəhəri");
    expect(formatPlace({ place: { district: "zaqatala", locationId: null, name: null } }, district)).toBe("Zaqatala");
  });

  it("names a town in the app's language, and once", () => {
    const names: Record<string, string> = { sheki: "Shaki", qax: "Gakh" };
    const district = (slug: string) => names[slug] ?? slug;
    const place = (slug: string, name: string) => ({ place: { district: slug, locationId: 1, name } });
    expect(formatPlace(place("sheki", "Şəki şəhəri"), district)).toBe("Shaki");
    expect(formatPlace(place("sheki", "Şəki"), district)).toBe("Shaki");
    expect(formatPlace(place("sheki", "Kiş"), district)).toBe("Kiş, Shaki");
  });

  it("guesses the walk to a place close by", () => {
    expect(formatWalk({ distanceMeters: 640 }, az)).toBe("≈ 10 dəq piyada");
    expect(formatWalk({ distanceMeters: 0 }, az)).toBe("≈ 1 dəq piyada");
    expect(formatWalk({ distanceMeters: 2600 }, az)).toBeNull();
    expect(formatWalk({ distanceMeters: null }, az)).toBeNull();
  });

  it("shows the size of a file", () => {
    expect(formatFileSize(300, az)).toBe("1 KB");
    expect(formatFileSize(245_000, az)).toBe("239 KB");
    expect(formatFileSize(1_300_000, az)).toBe("1,2 MB");
    expect(formatFileSize(1_300_000, en)).toBe("1.2 MB");
  });

  it("knows what is this week", () => {
    const now = Date.parse("2026-12-24T12:00:00.000Z");
    expect(isWithinDays("2026-12-31T11:00:00.000Z", 7, now)).toBe(true);
    expect(isWithinDays("2026-12-31T13:00:00.000Z", 7, now)).toBe(false);
  });

  it("draws categories newer than the app as other", () => {
    expect(categoryLook("healthcare")).toBe("health");
    expect(categoryLook("space_travel")).toBe("other");
    expect(categoryLook("toString")).toBe("other");
  });
});

describe("filters", () => {
  const filters: JobFilters = {
    text: " ofisiant ",
    types: ["PART_TIME", "ONE_DAY"],
    categories: ["service"],
    districts: ["sheki"],
    place: { id: 3802, name: "Şəki şəhəri" },
    pay: "HOUR",
    payMin: 3,
  };

  it("become a query the server accepts", () => {
    const query = toJobsQuery(filters);
    expect(query).toEqual({
      q: "ofisiant",
      types: ["ONE_DAY", "PART_TIME"],
      categories: ["service"],
      districts: ["sheki"],
      locationId: 3802,
      pay: "HOUR",
      payMin: 3,
    });
    const asSent = Object.fromEntries(Object.entries(query).map(([key, value]) => [key, String(value)]));
    expect(jobsQuerySchema.parse(asSent)).toMatchObject(query);
  });

  it("leave out what is not set, so that equal filters share their results", () => {
    expect(toJobsQuery({ ...noFilters, text: "  " })).toEqual({});
    expect(toJobsQuery({ ...noFilters, districts: ["qax", "baki"] })).toEqual(toJobsQuery({ ...noFilters, districts: ["baki", "qax"] }));
  });

  it("drop the village with its district and the amount with its period", () => {
    expect(changeFilters(filters, { districts: ["sheki", "qax"] }).place).toBeNull();
    expect(changeFilters(filters, { pay: "DAY" })).toMatchObject({ pay: "DAY", payMin: null });
    expect(changeFilters(filters, { types: [] })).toMatchObject({ place: filters.place, payMin: 3 });
  });

  it("are counted without the text, pay and its amount as one", () => {
    expect(countFilters(filters)).toBe(6);
    expect(countFilters({ ...noFilters, text: "kassir" })).toBe(0);
  });

  it("are read from a link, without unknown values", () => {
    expect(readSearchParams({ types: "ONE_DAY,NIGHT", categories: "sales", pay: "YEAR" })).toEqual({
      ...noFilters,
      types: ["ONE_DAY"],
      categories: ["sales"],
    });
  });
});

describe("recent searches", () => {
  beforeEach(() => recentSearches.set([]));

  it("come newest first, once each, at most eight", () => {
    for (const search of ["a1", "b1", "c1", "d1", "e1", "f1", "g1", "h1", "i1", " İşçi ", "işçi"]) rememberSearch(search);
    expect(recentSearches.get()).toEqual(["işçi", "i1", "h1", "g1", "f1", "e1", "d1", "c1"]);
  });

  it("ignore an empty text and can be removed", () => {
    rememberSearch(" ");
    rememberSearch("kassir");
    forgetSearch("kassir");
    expect(recentSearches.get()).toEqual([]);
  });
});

it("finds districts typed without Azerbaijani letters", () => {
  expect(foldForSearch("Şəki")).toBe("seki");
  expect(foldForSearch("BAKI")).toBe(foldForSearch("Bakı"));
});
