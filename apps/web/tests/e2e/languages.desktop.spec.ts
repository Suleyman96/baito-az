import { expect, test } from "@playwright/test";
import az from "../../src/i18n/dictionaries/az.json";
import en from "../../src/i18n/dictionaries/en.json";
import ja from "../../src/i18n/dictionaries/ja.json";
import ru from "../../src/i18n/dictionaries/ru.json";
import { jobLink } from "./helpers";

for (const [lang, dict] of Object.entries({ az, en, ja, ru })) {
  test.describe(lang, () => {
    test.use({ locale: lang });

    test(`the site works in ${lang}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const main = page.getByRole("main");

      // The browser's language decides where "/" leads
      await page.goto("/");
      await expect(page).toHaveURL(`/${lang}`);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByRole("heading", { level: 1, name: dict.home.title })).toBeVisible();

      await page.goto(`/${lang}/jobs`);
      await expect(page.getByRole("heading", { level: 1, name: dict.jobsPage.title })).toBeVisible();
      await main.getByRole("searchbox").fill("Kassir");
      await main.getByRole("button", { name: dict.home.search, exact: true }).click();
      await jobLink(page, "Kassir").click();
      await expect(page.getByRole("heading", { level: 2, name: dict.job.description })).toBeVisible();
      await expect(page.getByRole("link", { name: dict.auth.loginToApply })).toBeVisible();

      // Switching the language stays on the same job
      const other = lang === "en" ? "az" : "en";
      const path = new URL(page.url()).pathname;
      await page.getByRole("combobox", { name: dict.nav.language }).selectOption(other);
      await expect(page).toHaveURL(path.replace(`/${lang}/`, `/${other}/`));
      await expect(page.locator("html")).toHaveAttribute("lang", other);
      expect(errors).toEqual([]);
    });
  });
}
