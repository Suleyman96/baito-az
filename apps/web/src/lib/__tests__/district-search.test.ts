import { describe, expect, it } from "vitest";
import az from "@/i18n/dictionaries/az.json";
import ru from "@/i18n/dictionaries/ru.json";
import { matchingDistricts } from "../district-search";

describe("matchingDistricts", () => {
  it("finds a district by its name, in any case and without Azerbaijani letters", () => {
    for (const query of ["Şəki", "ŞƏKİ", "seki", " şək ", "sheki"]) expect(matchingDistricts(query, az)).toContain("sheki");
  });
  it("uses the names of the page's language", () => {
    expect(matchingDistricts(ru.districts.zaqatala, ru)).toEqual(["zaqatala"]);
  });
  it("matches nothing for a job title, one letter or no text", () => {
    for (const query of ["ofisiant", "b", "", undefined]) expect(matchingDistricts(query, az)).toEqual([]);
  });
});
