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
    [en.nav.tabApplicants, "/my/applications"],
    [en.nav.tabProfile, "/account"],
  ]);
});

test("an admin reaches the admin pages from the bottom of the phone", async ({ page }) => {
  await logIn(page, demo.admin);
  await openEach(page, [
    [en.nav.tabDiscover, ""],
    [en.nav.admin, "/admin"],
    [en.nav.tabProfile, "/account"],
  ]);
});
