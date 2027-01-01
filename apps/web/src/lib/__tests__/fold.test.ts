import { expect, it } from "vitest";
import { matchingSlugs } from "@/config/professions";
import { fold, FOLDED_LETTERS } from "../fold";

it("makes one text of all the ways to type a word", () => {
  for (const text of ["FƏHLƏ", "fəhlə", "Fehle"]) expect(fold(text)).toBe("fehle");
  for (const text of ["İŞÇİ", "işçi", "isci", "ishchi", "ISCI", "İşçi".normalize("NFD")]) expect(fold(text)).toBe("isci");
  expect(fold("Ağdaş, Göyçay, Üzüm, ЁЛКА 50%")).toBe("agdas, goycay, uzum, елка 50%");
});

it("has a letter for each letter, which SQL needs", () => {
  expect([...FOLDED_LETTERS.to]).toHaveLength([...FOLDED_LETTERS.from].length);
});

it("finds professions without Azerbaijani letters", () => {
  expect(matchingSlugs("fehle").professions).toEqual(matchingSlugs("fəhlə").professions);
  expect(matchingSlugs("fehle").professions.length).toBeGreaterThan(0);
  expect(matchingSlugs("surucu").professions).toEqual(matchingSlugs("Sürücü").professions);
});
