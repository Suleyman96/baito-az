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
    [en.nav.tabPost, "/jobs/new"],
    [en.nav.tabHiring, "/my/applications"],
    [en.nav.tabProfile, "/account"],
  ]);
  // Who applied and who was hired are two views behind one tab
  await page.goto("/en/my/applications");
  const views = page.getByRole("main").getByRole("navigation", { name: en.work.views });
  await views.getByRole("link", { name: en.work.employer.past.split(" (")[0] }).click();
  await expect(page).toHaveURL("/en/my/work?view=past");
  await expect(current(page)).toContainText(en.nav.tabHiring);
  await views.getByRole("link", { name: en.applications.titleEmployer }).click();
  await expect(page).toHaveURL("/en/my/applications");
});

test("a job seeker reaches their work from the bottom of the phone", async ({ page }) => {
  await logIn(page, demo.seeker);
  await bar(page).getByRole("link", { name: en.nav.tabWork }).click();
  await expect(page).toHaveURL("/en/my/work");
  await expect(current(page)).toHaveText(en.nav.tabWork);
});

test("no label at the bottom is cut off on a narrow phone", async ({ page }) => {
  for (const who of [null, demo.seeker, demo.restaurant]) {
    await page.context().clearCookies();
    if (who) await logIn(page, who);
    for (const lang of ["az", "en", "ru", "ja"]) {
      await page.goto(`/${lang}${who ? "/my/work" : "/map"}`);
      const labels = page.locator("nav.fixed .truncate");
      await expect(labels.first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 640 });
        expect.soft(await labels.evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent)), `${lang} ${width}`).toEqual([]);
      }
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
