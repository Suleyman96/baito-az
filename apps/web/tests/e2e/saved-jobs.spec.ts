import { expect, test, type Page } from "@playwright/test";
import { en, fillLogin, jobLink, newPerson, openAccountMenu, otherPerson, register, searchFor } from "./helpers";

const JOB = "Kassir (axşam növbəsi)";
const main = (page: Page) => page.getByRole("main");
const save = (page: Page, title = JOB) => main(page).getByRole("button", { name: en.saved.save.replace("{title}", title), exact: true });
const unsave = (page: Page, title = JOB) => main(page).getByRole("button", { name: en.saved.unsave.replace("{title}", title), exact: true });
const count = (n: number) => en.saved.count.replace("{count}", String(n));

/**
 * The action's answer, so that a reload afterwards shows what was stored and not what the page assumed.
 * A click before the scripts have started sends the plain form, which is answered with a redirect.
 */
const stored = (page: Page) => page.waitForResponse((response) => response.request().method() === "POST" && response.status() < 400);

test("a job is saved from a list, shown on the job page and among the saved jobs, and taken off again", async ({ page }) => {
  const person = newPerson();
  await register(page, person);
  await searchFor(page, JOB);
  await Promise.all([stored(page), save(page).click()]);
  await expect(unsave(page)).toBeVisible();
  await page.reload();
  await expect(unsave(page)).toBeVisible();

  await jobLink(page, JOB).click();
  await expect(page).toHaveURL(/\/en\/jobs\/.+/);
  await expect(unsave(page)).toBeVisible();

  const menu = await openAccountMenu(page, person.name);
  await menu.getByRole("link", { name: en.saved.title, exact: true }).click();
  await expect(page).toHaveURL("/en/my/saved");
  await expect(main(page).getByRole("heading", { name: count(1) })).toBeVisible();
  await expect(jobLink(page, JOB)).toBeVisible();

  await unsave(page).click();
  const empty = main(page).getByRole("heading", { name: en.saved.empty });
  await expect(empty).toBeVisible();
  // The button is gone, so the keyboard goes on from the count
  await expect(empty).toBeFocused();
  await page.reload();
  await expect(empty).toBeVisible();
});

test("a visitor who saves a job logs in and comes back to the same search", async ({ page, browser }) => {
  const person = newPerson();
  await register(page, person);
  const visitor = await otherPerson(browser, page);
  await searchFor(visitor, JOB);
  await save(visitor).click();
  await expect(visitor).toHaveURL(/\/en\/login\?next=/);
  await fillLogin(visitor, person.email, person.password);
  await expect(visitor).toHaveURL((url) => url.pathname === "/en/jobs" && url.searchParams.get("q") === JOB);
  await save(visitor).click();
  await expect(unsave(visitor)).toBeVisible();
  await visitor.context().close();
});

test("the saved jobs page asks a visitor to log in first", async ({ page }) => {
  await page.goto("/en/my/saved");
  await expect(page).toHaveURL(`/en/login?next=${encodeURIComponent("/en/my/saved")}`);
  await expect(main(page).getByText(en.auth.loginForSaved)).toBeVisible();
  await expect(main(page).getByRole("link", { name: en.auth.submitRegister })).toHaveAttribute("href", `/en/register?next=${encodeURIComponent("/en/my/saved")}`);
  await page.goto("/en/my/applications");
  await expect(main(page).getByText(en.auth.loginForApplications)).toBeVisible();
  // Any other address gets no text, and is not repeated on the page
  await page.goto("/en/login?next=/en/my/offers-of-someone");
  await expect(main(page).getByRole("button", { name: en.auth.submitLogin })).toBeVisible();
  await expect(main(page).getByText(en.auth.loginForSaved)).toHaveCount(0);
  await expect(main(page)).not.toContainText("offers-of-someone");
});

test("a heart changes at once, and changes back with a message when saving fails", async ({ page }) => {
  await register(page, newPerson());
  await searchFor(page, JOB);
  await expect(save(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
  let fail = () => {};
  const failing = new Promise<void>((resolve) => (fail = resolve));
  await page.route("**/en/jobs**", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await failing;
    await route.abort();
  });
  await save(page).click();
  // Before any answer
  await expect(unsave(page)).toBeVisible();
  fail();
  const message = page.getByRole("alert").filter({ hasText: en.saved.failed });
  await expect(message).toBeVisible();
  await expect(save(page)).toBeVisible();

  // Nobody has to read it in a hurry, and closing it does not lose the keyboard's place
  await page.waitForTimeout(9000);
  await expect(message).toBeVisible();
  await save(page).focus();
  await message.getByRole("button", { name: en.offers.close }).focus();
  await page.keyboard.press("Enter");
  await expect(message).toBeHidden();
  await expect(save(page)).toBeFocused();
});

test("hearts work while the page's scripts have not arrived", async ({ page, browser }) => {
  const visitor = await otherPerson(browser, page);
  await visitor.route(/\/_next\/static\/.*\.js/, (route) => route.abort());
  const address = `/en/jobs?q=${encodeURIComponent(JOB)}`;

  await visitor.goto(address);
  await save(visitor).click();
  await expect(visitor).toHaveURL(/\/en\/login\?next=/);
  await visitor.context().close();

  await register(page, newPerson());
  await page.route(/\/_next\/static\/.*\.js/, (route) => route.abort());
  await page.goto(address);
  await save(page).click();
  await expect(unsave(page)).toBeVisible();
  await page.goto("/en/my/saved");
  await unsave(page).click();
  await expect(main(page).getByRole("heading", { name: en.saved.empty })).toBeVisible();
});
