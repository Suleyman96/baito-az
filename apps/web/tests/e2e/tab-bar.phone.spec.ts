import { expect, test, type Page } from "@playwright/test";
import { demo, en, logIn } from "./helpers";

const bar = (page: Page) => page.getByRole("navigation", { name: en.nav.tabs });
const current = (page: Page) => bar(page).locator('[aria-current="page"]');

/** Opens every tab in turn: its page answers, and only that tab is highlighted */
async function openEach(page: Page, tabs: [name: string, path: string][]) {
  await expect(bar(page).getByRole("link")).toHaveCount(tabs.length);
  for (const [name, path] of tabs) {
    await bar(page).getByRole("link", { name }).click();
    await expect(page).toHaveURL(`/en${path}`);
    await expect(current(page)).toHaveCount(1);
    await expect(current(page)).toContainText(name);
    await expect(bar(page)).toBeInViewport({ ratio: 1 });
  }
}

test("an employer has their own tabs at the bottom of the phone", async ({ page }) => {
  await logIn(page, demo.restaurant);
  await openEach(page, [
    [en.nav.tabDiscover, ""],
    [en.nav.tabMyJobs, "/my/jobs"],
    [en.nav.tabApplicants, "/my/applications"],
    [en.nav.tabHired, "/my/work"],
    [en.nav.tabProfile, "/account"],
  ]);
  // Posting a job has no tab: it is the button of the home page
  await page.goto("/en");
  await page.getByRole("main").getByRole("link", { name: en.nav.postJob }).filter({ visible: true }).click();
  await expect(page).toHaveURL("/en/jobs/new");
  await expect(current(page)).toContainText(en.nav.tabMyJobs);
});

test("a job seeker reaches their work from the bottom of the phone", async ({ page }) => {
  await logIn(page, demo.seeker);
  await bar(page).getByRole("link", { name: en.nav.tabWork }).click();
  await expect(page).toHaveURL("/en/my/work");
  await expect(current(page)).toHaveText(en.nav.tabWork);
});

test("no label at the bottom is cut off on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  for (const who of [demo.seeker, demo.restaurant]) {
    await page.context().clearCookies();
    await logIn(page, who);
    for (const lang of ["az", "en", "ru", "ja"]) {
      await page.goto(`/${lang}/my/work`);
      const labels = page.locator('nav:has(a[href$="/my/work"][aria-current]) .truncate');
      await expect(labels.first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect.soft(await labels.evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent)), lang).toEqual([]);
    }
  }
});

test("an admin reaches the admin pages from the bottom of the phone", async ({ page }) => {
  await logIn(page, demo.admin);
  await openEach(page, [
    [en.nav.tabDiscover, ""],
    [en.nav.admin, "/admin"],
    [en.nav.tabProfile, "/account"],
  ]);
});
