import { expect, it } from "vitest";
import { locales } from "@/i18n/config";
import az from "@/i18n/dictionaries/az.json";
import en from "@/i18n/dictionaries/en.json";
import ja from "@/i18n/dictionaries/ja.json";
import ru from "@/i18n/dictionaries/ru.json";
import { readCode } from "../code-input";
import { askedIn, hashCode, newCode } from "../phone-code";

const ready = { az: az.phoneCode.message, en: en.phoneCode.message, ja: ja.phoneCode.message, ru: ru.phoneCode.message };

it("makes codes of six digits", () => {
  for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^\d{6}$/);
});

it.each([["012345", "012345"], [" 123 456 ", "123456"], ["123-456", "123456"], ["12345", null], ["1234567", null], ["12345a", null], [null, null]])("reads the code in %j", (typed, code) =>
  expect(readCode(typed)).toBe(code),
);

it("hashes a code for one account and number only", () => {
  const code = { userId: "a", phone: "+994501234567", code: "123456" };
  const hash = hashCode("key", code);
  for (const other of [{ ...code, userId: "b" }, { ...code, phone: "+994501234568" }, { ...code, code: "123457" }]) expect(hashCode("key", other)).not.toBe(hash);
  expect(hashCode("other key", code)).not.toBe(hash);
});

it.each(locales)("knows the ready message in %s", (lang) => {
  expect(askedIn(ready[lang], ready)).toBe(lang);
  expect(askedIn(`  ${ready[lang].toUpperCase().toLowerCase()} \n`, ready)).toBe(lang);
});

it("answers a changed message that names the site in Azerbaijani, and nothing else", () => {
  expect(askedIn("salam, BAITO kod", ready)).toBe("az");
  expect(askedIn("Salam", ready)).toBeNull();
});
