import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import en from "../../src/i18n/dictionaries/en.json";

// Elements are found by role and label, with the site's own texts, so a new look or wording does not break the tests
export { en };

/** Demo accounts from prisma/seed.ts */
export const demo = {
  password: "demo1234",
  admin: "admin@baito.test",
  market: "market@baito.test",
  restaurant: "restoran@baito.test",
  privatePerson: "private@baito.test",
  seeker: "seeker@baito.test",
};

/** Random letters: names may not contain digits, and every run and screen size needs its own people and jobs. */
export function randomLetters(length = 10) {
  return Array.from({ length }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");
}

export function newPerson() {
  const id = randomLetters();
  return { name: `Test ${id}`, email: `${id}@e2e.test`, password: "e2e-test-1234" };
}

const main = (page: Page) => page.getByRole("main");

export async function logIn(page: Page, identifier: string, password = demo.password) {
  await page.goto("/en/login");
  await fillLogin(page, identifier, password);
  await expect(page).toHaveURL("/en");
}

export async function fillLogin(page: Page, identifier: string, password: string) {
  await main(page).getByRole("textbox", { name: en.auth.identifier }).fill(identifier);
  await main(page).getByLabel(en.auth.password).fill(password);
  await main(page).getByRole("button", { name: en.auth.submitLogin }).click();
}

export async function register(page: Page, person: ReturnType<typeof newPerson>) {
  await page.goto("/en/register");
  const form = main(page);
  await form.getByRole("textbox", { name: en.auth.name }).fill(person.name);
  await form.getByRole("textbox", { name: en.auth.email }).fill(person.email);
  await form.getByLabel(en.auth.password).fill(person.password);
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: en.auth.submitRegister }).click();
  await expect(page).toHaveURL("/en");
}

/** A mobile number of its own for every run and screen size. */
export const newPhone = () => `055 ${String(Math.floor(2_000_000 + Math.random() * 7_999_999)).replace(/(...)(..)(..)/, "$1 $2 $3")}`;

/** The account page's form with the name, email and phone. The password form below has fields of the same names. */
export const accountDetails = (page: Page) => main(page).locator("#account-details");

/** A page of someone else, with its own cookies and the same screen size. */
export async function otherPerson(browser: Browser, page: Page) {
  const context = await browser.newContext({ viewport: page.viewportSize() });
  return context.newPage();
}

/**
 * The open account menu: the account dropdown on a wide screen, the site menu on a phone.
 * The only place that knows how the header is built.
 */
export async function openAccountMenu(page: Page, userName: string): Promise<Locator> {
  const header = page.getByRole("banner");
  const button = header.getByLabel(en.nav.menu, { exact: true }).or(header.getByLabel(userName, { exact: true })).filter({ visible: true });
  await button.click();
  return header;
}

/** Repeats a choice until it has an effect: one made before the page's JavaScript has started is lost. */
export async function untilItWorks(act: () => Promise<unknown>, effect: () => Promise<unknown>) {
  await expect(async () => {
    await act();
    await effect();
  }).toPass({ timeout: 15_000 });
}

export async function searchFor(page: Page, text: string) {
  await page.goto("/en/jobs");
  await main(page).getByRole("searchbox", { name: en.home.searchPlaceholder }).fill(text);
  await main(page).getByRole("button", { name: en.home.search, exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("q") === text);
}

export const resultCount = (page: Page, count: number) => page.getByRole("heading", { name: en.home.results.replace("{count}", String(count)), exact: true });

/** A job in a list. The address tells it apart from the "remove filter" link, which can carry the same words. */
export const jobLink = (page: Page, title: string) => main(page).getByRole("link", { name: title }).and(page.locator('[href*="/jobs/"]'));

/**
 * Chooses in a select the way a person's browser does: the page may draw itself anew between "input" and "change".
 * Playwright's selectOption sends both at once, which hides a select that loses the choice in between.
 */
export async function chooseLikeAPerson(select: Locator, label: string) {
  await select.evaluate(async (el: HTMLSelectElement, wanted) => {
    el.value = [...el.options].find((option) => option.label === wanted)!.value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, label);
}
