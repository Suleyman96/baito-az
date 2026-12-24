import { formatPosition as contractFormat, HEADERS, jobsMapQuerySchema, jobsQuerySchema, type JobPin } from "@baito/contracts";
import { describe, expect, it } from "vitest";
import az from "@/i18n/dictionaries/az.json";
import en from "@/i18n/dictionaries/en.json";
import { parseJobFilters } from "../filters";
import { apiFilters } from "../map/api";
import { azerbaijan, contains, groupPins, isOnePlace, nearbyRegion, needsSearch, regionOf, toBounds, toSearchBounds } from "../map/areas";
import { approximateAreas, distanceText, pinPay, toPinViews, withDistances, type MapTexts } from "../map/jobs";
import { formatPosition, POSITION_HEADER } from "../map/position";

const texts = (dict: typeof az) => ({ ...dict, retry: "", loading: "", unavailableJob: "", noResults: "" }) as unknown as MapTexts;
const size = { width: 390, height: 600 };
const zaqatala = { latitude: 41.6348, longitude: 46.6433 };

const pin = (id: string, latitude: number, longitude: number, more: Partial<JobPin> = {}): JobPin => ({
  id,
  title: `Job ${id}`,
  employmentType: "ONE_DAY",
  category: "other",
  company: { id: "c", name: "Market", logo: null, isPrivatePerson: false },
  place: { district: "zaqatala", locationId: 1, name: "Zaqatala şəhəri" },
  position: { latitude, longitude, approximate: false },
  pay: { min: 40, max: null, period: "JOB" },
  ...more,
});

describe("the searched area", () => {
  it("covers what is visible", () => {
    for (const region of [azerbaijan, nearbyRegion(zaqatala)]) expect(contains(toSearchBounds(region), toBounds(region))).toBe(true);
  });

  it("does not tell where in it the visitor is", () => {
    // A walk of 11 km, asking every 110 m: only a few different addresses
    const addresses = Array.from({ length: 100 }, (_, step) => JSON.stringify(toSearchBounds(nearbyRegion({ latitude: 41.6 + step / 1000, longitude: 46.6433 }))));
    expect(new Set(addresses).size).toBeLessThanOrEqual(5);
  });

  it("is searched again after leaving it, or closer up when there was too much", () => {
    const searched = toSearchBounds(nearbyRegion(zaqatala));
    const closer = toBounds({ ...zaqatala, latitudeDelta: 0.02, longitudeDelta: 0.02 });
    expect(needsSearch(searched, toBounds(nearbyRegion(zaqatala)), false)).toBe(false);
    expect(needsSearch(searched, toBounds(nearbyRegion({ latitude: 41.2, longitude: 47.17 })), false)).toBe(true);
    expect(needsSearch(searched, closer, false)).toBe(false);
    expect(needsSearch(searched, closer, true)).toBe(true);
  });

  it("is one that the API accepts, with the website's filters", () => {
    const filters = apiFilters(parseJobFilters({ q: "satıcı", type: "PART_TIME", category: "sales", district: "sheki", location: "7", pay: "HOUR", payMin: "3,50", page: "4" }));
    const expected = { q: "satıcı", types: ["PART_TIME"], categories: ["sales"], districts: ["sheki"], locationId: 7, pay: "HOUR", payMin: 3.5 };
    const query = { ...Object.fromEntries(new URLSearchParams(filters)), ...Object.fromEntries(Object.entries(toSearchBounds(azerbaijan)).map(([side, value]) => [side, String(value)])) };
    expect(jobsMapQuerySchema.parse(query)).toMatchObject(expected);
    expect(jobsQuerySchema.parse(Object.fromEntries(new URLSearchParams(filters)))).toMatchObject(expected);
    expect(filters).not.toContain("page");
    expect(apiFilters(parseJobFilters({}))).toBe("");
  });
});

describe("groups of pins", () => {
  const region = nearbyRegion(zaqatala);
  const pins = [pin("a", 41.63, 46.64), pin("b", 41.6301, 46.6401), pin("c", 41.66, 46.67)];

  it("join pins that would cover each other, but never hide the chosen one", () => {
    const ids = (first?: string) => groupPins(pins, region, size, first).map((group) => group.pins.map(({ id }) => id));
    expect(ids()).toEqual([["a", "b"], ["c"]]);
    expect(ids("b")).toEqual([["a"], ["b"], ["c"]]);
  });

  it("come apart closer up, unless they are one place", () => {
    const near = [pin("a", 41.63, 46.64), pin("e", 41.633, 46.64)];
    expect(groupPins(near, region, size)).toHaveLength(1);
    expect(groupPins(near, regionOf(near.map(({ position }) => position)), size)).toHaveLength(2);
    expect(isOnePlace([pins[0], pins[2]])).toBe(false);
    expect(isOnePlace([pins[0], pin("d", 41.63, 46.64)])).toBe(true);
  });
});

describe("pins", () => {
  const view = (job: JobPin, dict = texts(az), lang: "az" | "en" = "az") => toPinViews(groupPins([job], nearbyRegion(zaqatala), size), [], dict, lang)[0];

  it("are named with job, pay and place", () => {
    expect(view(pin("a", 41.63, 46.64))).toMatchObject({ text: "40 ₼", label: "Job a, 40 ₼ / iş, Zaqatala şəhəri", look: "exact", chosen: false });
  });

  it("differ when the place is not exact", () => {
    const job = pin("a", 41.63, 46.64, { position: { latitude: 41.63, longitude: 46.64, approximate: true } });
    expect(view(job)).toMatchObject({ text: "≈ 40 ₼", label: "Job a, 40 ₼ / iş, Zaqatala şəhəri, təxmini yer", look: "approximate" });
  });

  it("say how many jobs a group has, and where", () => {
    const groups = groupPins([pin("a", 41.63, 46.64), pin("b", 41.63, 46.64)], nearbyRegion(zaqatala), size);
    // Pointing at one of its jobs in the list lights up the group
    expect(toPinViews(groups, ["b"], texts(en as unknown as typeof az), "en")).toMatchObject([{ text: "2 jobs", label: "2 jobs: Zaqatala şəhəri", look: "group", chosen: true }]);
  });

  it("write the pay as short as they can", () => {
    const pay = (min: number | null, max: number | null, period: JobPin["pay"]["period"] = "MONTH") => pinPay({ min, max, period }, texts(az), "az");
    expect([pay(450, 600), pay(500, null), pay(null, 600), pay(null, null), pay(3.5, null, "HOUR")]).toEqual(["450–600 ₼", "500+ ₼", "≤ 600 ₼", "Razılaşma ilə", "3,50 ₼"]);
  });

  it("have a circle only when their place is not exact, and only close up", () => {
    const approximate = (id: string, latitude: number) => pin(id, latitude, 46.64, { position: { latitude, longitude: 46.64, approximate: true } });
    const near = nearbyRegion(zaqatala);
    const groups = groupPins([pin("a", 41.66, 46.67), approximate("b", 41.63), approximate("c", 41.63)], near, size);
    expect(approximateAreas(groups, near)).toEqual([{ latitude: 41.63, longitude: 46.64 }]);
    expect(approximateAreas(groups, azerbaijan)).toEqual([]);
  });
});

describe("distances", () => {
  it("sort the jobs, and say when they are not exact", () => {
    const far = pin("far", 41.2, 47.17, { position: { latitude: 41.2, longitude: 47.17, approximate: true } });
    const jobs = withDistances([far, pin("near", 41.63, 46.64)], zaqatala);
    expect(jobs.map(({ id }) => id)).toEqual(["near", "far"]);
    expect(jobs.map((job) => distanceText(job, texts(az), "az"))).toEqual(["600 m", "≈ 65 km"]);
    expect(distanceText({ distanceMeters: 3449, position: null }, texts(az), "az")).toBe("3,4 km");
    expect(distanceText({ distanceMeters: 3449, position: null }, texts(az), "en")).toBe("3.4 km");
  });

  it("are not there without a position", () => {
    const [job] = withDistances([pin("a", 41.63, 46.64)], null);
    expect(distanceText(job, texts(az), "az")).toBeNull();
  });
});

describe("the visitor's position", () => {
  it("is rounded and sent as the contract says", () => {
    for (const position of [{ latitude: 41.634849, longitude: 46.643351 }, { latitude: -0.0004, longitude: 179.99951 }]) expect(formatPosition(position)).toBe(contractFormat(position));
    expect(POSITION_HEADER).toBe(HEADERS.position);
  });
});
