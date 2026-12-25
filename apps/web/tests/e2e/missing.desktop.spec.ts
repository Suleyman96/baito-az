import { expect, test } from "@playwright/test";
import en from "../../src/i18n/dictionaries/en.json";

test("an address with a zero character shows the 404 page", async ({ page }) => {
  for (const address of ["/en/jobs/a%00b", "/en/jobs/a.b%00", "/en/companies/%00", "/en/jobs?q=a%00b", "/en/workers?q=%00", "/%00"]) {
    expect((await page.request.get(address)).status(), address).toBe(404);
  }
  await page.goto("/en/jobs/a%00b");
  await expect(page.getByRole("heading", { name: en.errorPage.notFoundTitle })).toBeVisible();
});

// These pages are sent while the database is still being asked, so their status is always 200
test("search engines are told not to list a job, company or person that does not exist", async ({ page }) => {
  for (const section of ["jobs", "companies", "workers"]) {
    await page.goto(`/en/${section}/nothing`);
    await expect(page.locator('meta[name="robots"]'), section).toHaveAttribute("content", /noindex/);
  }
  await page.goto("/en/jobs");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});
