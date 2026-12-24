import { expect, test, type Page } from "@playwright/test";
import { en, fillLogin, jobLink, newPerson, openAccountMenu, register, resultCount } from "./helpers";

// Finding a job and applying with the keyboard alone: where the focus goes, and what a screen reader is told

const announced = (page: Page) => page.locator("[data-announcer]");

test("the first Tab leads past the header", async ({ page }) => {
  await page.goto("/en/jobs");
  // The rest of the page streams in after its start. Nobody presses three keys before that
  const search = page.getByRole("searchbox", { name: en.home.searchPlaceholder });
  await expect(search).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: en.nav.skip });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
});

test("a refused login brings the keyboard back to the form and is said every time", async ({ page }) => {
  await page.goto("/en/login");
  const main = page.getByRole("main");
  const identifier = main.getByRole("textbox", { name: en.auth.identifier });
  const { email } = newPerson();
  await fillLogin(page, email, "not-the-password-1");
  await expect(main.getByRole("alert")).toHaveText(en.auth.errors.invalidCredentials);
  await expect(identifier).toBeFocused();
  await fillLogin(page, email, "not-the-password-1");
  await expect(announced(page)).toHaveText(en.auth.errors.invalidCredentials);
  await expect(identifier).toBeFocused();
});

test("removing a filter keeps the keyboard's place and says the new number of jobs", async ({ page }) => {
  await page.goto("/en/jobs?type=ONE_DAY&pay=JOB");
  const remove = page.getByRole("link", { name: en.home.removeFilter.replace("{name}", "") });
  await expect(remove).toHaveCount(2);
  await remove.first().press("Enter");
  await expect(remove).toHaveCount(1);
  await expect(remove).toBeFocused();
  const found = page.getByRole("heading", { level: 2, name: en.home.results.replace("{count}", "") }).first();
  await expect(announced(page)).toHaveText(await found.innerText());
});

test("another page starts at its content and says its own title", async ({ page }) => {
  await page.goto("/en/jobs");
  await jobLink(page, "Bağda ağac budama").press("Enter");
  await expect(page).toHaveURL(/\/en\/jobs\/.+/);
  await expect(page.getByRole("main")).toBeFocused();
  // Once: by Next.js when the title is there in time, and by the site when it streams in later
  const spoken = () =>
    page.evaluate(() => [document.querySelector("next-route-announcer")?.shadowRoot, document.querySelector("[data-announcer]")].filter((each) => each?.textContent?.startsWith("Bağda ağac budama")).length);
  await expect.poll(spoken).toBe(1);
});

test("Escape closes the account menu and returns to its button", async ({ page }) => {
  const person = newPerson();
  await register(page, person);
  const header = await openAccountMenu(page, person.name);
  const link = header.getByRole("link", { name: en.nav.myApplications }).filter({ visible: true });
  await link.focus();
  await page.keyboard.press("Escape");
  await expect(link).toHaveCount(0);
  await expect(header.locator("summary").filter({ visible: true })).toBeFocused();
});

test("after applying and after withdrawing, the keyboard is at the answer", async ({ page }) => {
  await register(page, newPerson());
  // A one-day job needs no CV
  await page.goto("/en/jobs?type=ONE_DAY");
  await jobLink(page, "Bağda ağac budama").click();
  await page.getByRole("button", { name: en.apply.submit, exact: true }).press("Enter");
  await expect(page.locator("[data-result]").filter({ hasText: en.apply.already })).toBeFocused();
  await page.getByRole("main").locator("summary").filter({ hasText: en.applications.withdraw }).press("Enter");
  await page.getByRole("button", { name: en.applications.withdrawConfirm }).press("Enter");
  await expect(page.getByRole("status").filter({ hasText: en.apply.withdrawn.split("{date}")[0] })).toBeFocused();
});

test("applying the moment the job opens also leads to the answer", async ({ page }) => {
  await register(page, newPerson());
  await page.goto("/en/jobs?type=ONE_DAY");
  // A slow phone and a slow answer: the page is still about to take the keyboard to its start when the button is pressed
  await page.route(/\/en\/jobs\/.+/, async (route) => {
    if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.evaluate((label) => {
    const setIntervalNow = window.setInterval.bind(window);
    window.setInterval = ((run: () => void, ms: number) => setIntervalNow(run, ms === 50 ? 300 : ms)) as typeof window.setInterval;
    const observer = new MutationObserver(() => {
      const button = [...document.querySelectorAll("button")].find((el) => el.textContent === label && el.getClientRects().length > 0);
      if (!button) return;
      observer.disconnect();
      button.focus();
      button.click();
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
  }, en.apply.submit);
  await jobLink(page, "Bağda ağac budama").click();
  await expect(page.locator("[data-result]").filter({ hasText: en.apply.already })).toBeFocused();
});

test("Tab goes from the district to its villages, although they are still loading", async ({ page }) => {
  await page.goto("/en/jobs");
  await page.route(/\/api\/districts\//, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.getByRole("main").locator("summary").first().click();
  const district = page.getByRole("combobox", { name: en.home.allDistricts });
  await district.selectOption("zaqatala");
  await district.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("combobox", { name: en.home.allVillages })).toBeFocused();
});

test("on a page zoomed to 400 %, the bars scroll away with the page", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto("/en/jobs");
  await expect(resultCount(page, 0)).toHaveCount(0);
  const fixed = await page.evaluate(() =>
    [...document.querySelectorAll("header, nav, [data-apply-bar]")].filter((el) => el.getClientRects().length > 0 && ["fixed", "sticky"].includes(getComputedStyle(el).position)).length,
  );
  expect(fixed).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
