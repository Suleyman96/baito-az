import { describe, expect, it } from "vitest";
import az from "@/i18n/dictionaries/az.json";
import en from "@/i18n/dictionaries/en.json";
import ja from "@/i18n/dictionaries/ja.json";
import ru from "@/i18n/dictionaries/ru.json";
import { buildEmailChangedNotice } from "../auth/email-changed";
import { contactsDiffer } from "../contact-change";

describe("contactsDiffer", () => {
  const saved = { email: "ali@example.az", phone: "+994501234567" };
  it.each([
    [{ email: " Ali@Example.az ", phone: "050 123 45 67" }, false],
    [{ phone: "+994 50 123-45-67" }, false],
    [{}, false],
    [{ email: "", phone: saved.phone }, true],
    [{ email: saved.email, phone: "" }, true],
    [{ email: saved.email, phone: "050 123 45" }, true],
    [{ email: "ali2@example.az", phone: saved.phone }, true],
  ])("%j: %s", (typed, differs) => expect(contactsDiffer(typed, saved)).toBe(differs));
  it("sees a first contact as a change, and an empty one that stays empty not", () => {
    expect(contactsDiffer({ email: "a@b.az", phone: "" }, { email: "", phone: "" })).toBe(true);
    expect(contactsDiffer({ email: "a@b.az", phone: "" }, { email: "a@b.az", phone: "" })).toBe(false);
  });
});

it.each(Object.entries({ az, en, ja, ru }))("the notice to the old email has nothing left to fill in: %s", (_lang, texts) => {
  const email = buildEmailChangedNotice({ to: "old@example.az", name: "Əli", link: "https://baito.work/az/about", t: texts.account.emailChangedNotice });
  expect(email.to).toBe("old@example.az");
  expect(email.text).toContain("Əli");
  expect(email.text).toContain("https://baito.work/az/about");
  expect(email.subject + email.text).not.toMatch(/[{}]/);
});
