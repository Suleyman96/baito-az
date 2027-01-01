import { expect, test, type Page } from "@playwright/test";
import { demo, jobLink, logIn, searchFor } from "./helpers";
import { serveMap } from "./map-tiles";

/** Opens each page and checks that it neither scrolls sideways nor has content cut off at the edge. */
async function expectToFit(page: Page, addresses: string[]) {
  for (const address of addresses) {
    // The page streams in, and is complete when it has loaded
    const response = await page.goto(address);
    expect.soft(response?.status(), address).toBe(200);
    await expect(page).toHaveURL(address);
    const result = await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(1000, 0);
      const scrolled = window.scrollX;
      window.scrollTo(0, 0);

      // <body> cuts off what is too wide, so the page would not scroll even with a broken layout: measure the content too
      const insideScrollArea = (el: Element) => {
        for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
          if (getComputedStyle(up).overflowX !== "visible") return true;
        }
        return false;
      };
      const cutOff = [...document.querySelectorAll("a, button, input, select, textarea, label, h1, h2, h3, p, li, img")]
        .filter((el) => {
          const box = el.getBoundingClientRect();
          const outside = box.right > document.documentElement.clientWidth + 1 || box.left < -1;
          return outside && box.width > 1 && el.checkVisibility() && !insideScrollArea(el);
        })
        .map((el) => `${el.tagName}: ${el.textContent?.trim().slice(0, 40)}`);
      return { scrolled, cutOff };
    });
    expect.soft(result, address).toEqual({ scrolled: 0, cutOff: [] });
  }
}

for (const lang of ["az", "en", "ja", "ru"]) {
  test(`public pages fit a phone in ${lang}`, async ({ page }) => {
    await serveMap(page);
    await expectToFit(page, ["", "/jobs", "/map", "/map/workers", "/companies", "/categories", "/workers", "/about", "/login", "/register", "/forgot-password", "/privacy-policy", "/terms"].map((path) => `/${lang}${path}`));
  });
}

test("a job and a company page fit a phone", async ({ page }) => {
  await serveMap(page);
  await searchFor(page, "Kassir");
  await jobLink(page, "Kassir").click();
  await expect(page).toHaveURL(/\/jobs\/.+/);
  await expectToFit(page, [page.url(), (await page.getByRole("link", { name: "Bərəkət Market" }).getAttribute("href"))!]);
});

test("a job seeker's pages fit a phone", async ({ page }) => {
  await logIn(page, demo.seeker);
  await expectToFit(page, ["/en/account", "/en/my/profile", "/en/my/saved", "/en/my/alerts", "/en/my/applications", "/en/my/offers", "/en/my/reviews", "/en/my/messages", "/en/my/work", "/en/my/work?view=past"]);
});

test("an employer's pages fit a phone", async ({ page }) => {
  await logIn(page, demo.market);
  await expectToFit(page, ["/en", "/en/account", "/en/jobs/new", "/en/my/jobs", "/en/my/applications", "/en/my/messages", "/en/my/work", "/en/my/work?view=past"]);
});

test("the admin pages fit a phone", async ({ page }) => {
  await logIn(page, demo.admin);
  await expectToFit(page, ["/en/admin", "/en/admin/jobs", "/en/admin/users", "/en/admin/reports"]);
});
