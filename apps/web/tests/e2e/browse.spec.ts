import { expect, test, type Page } from "@playwright/test";
import { en, jobLink, resultCount, searchFor, untilItWorks } from "./helpers";

const select = (page: Page, name: string) => page.getByRole("main").getByRole("combobox", { name });
const search = (page: Page) => page.getByRole("main").getByRole("button", { name: en.home.search, exact: true }).click();

test("a visitor searches by keyword and opens a job", async ({ page }) => {
  await searchFor(page, "Kassir");
  await expect(resultCount(page, 1)).toBeVisible();
  await jobLink(page, "Kassir").click();
  await expect(page.getByRole("heading", { level: 1, name: "Kassir (axşam növbəsi)" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Bərəkət Market" })).toBeVisible();
  await expect(page.getByRole("link", { name: en.auth.loginToApply })).toBeVisible();
});

test("category and job type narrow the list, and the filters stay in the address", async ({ page }) => {
  await page.goto("/en/jobs");
  await select(page, en.home.allCategories).selectOption({ label: en.categories.service });
  await select(page, en.home.allTypes).selectOption({ label: en.jobType.FULL_TIME });
  await search(page);
  await expect(resultCount(page, 1)).toBeVisible();
  await expect(jobLink(page, "Aşpaz köməkçisi")).toBeVisible();

  // A shared link shows the same search
  await page.goto(page.url());
  await expect(select(page, en.home.allCategories)).toHaveValue("service");
  await expect(resultCount(page, 1)).toBeVisible();

  await page.getByRole("link", { name: en.home.removeFilter.replace("{name}", en.jobType.FULL_TIME) }).click();
  await expect(resultCount(page, 2)).toBeVisible();
  await expect(jobLink(page, "Ofisiant")).toBeVisible();
});

test("district, village and pay narrow the list", async ({ page }) => {
  await page.goto("/en/jobs");
  await page.getByText(en.home.moreFilters).click();
  await untilItWorks(
    () => select(page, en.home.allDistricts).selectOption({ label: en.districts.balaken }),
    () => expect(select(page, en.home.allVillages).getByRole("option", { name: "Katex" })).toBeAttached({ timeout: 2000 }),
  );
  await search(page);
  await expect(resultCount(page, 2)).toBeVisible();

  await select(page, en.home.allVillages).selectOption({ label: "Katex" });
  await search(page);
  await expect(resultCount(page, 1)).toBeVisible();
  await expect(jobLink(page, "Sürücü")).toBeVisible();

  // That job pays 600–700 a month
  const payMin = page.getByRole("spinbutton", { name: en.home.payMin });
  await payMin.fill("700");
  await search(page);
  await expect(page).toHaveURL(/payMin=700/);
  await expect(resultCount(page, 1)).toBeVisible();
  await payMin.fill("701");
  await search(page);
  await expect(page.getByText(en.home.noResults)).toBeVisible();
});

test("a search without results can be cleared", async ({ page }) => {
  await searchFor(page, "zzzzzz");
  await expect(page.getByText(en.home.noResults)).toBeVisible();
  await page.getByRole("link", { name: en.home.clear }).first().click();
  await expect(page).toHaveURL("/en/jobs");
  await expect(page.getByRole("link", { name: en.home.next })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: en.home.searchPlaceholder })).toHaveValue("");
});
