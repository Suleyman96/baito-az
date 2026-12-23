import { expect, test } from "@playwright/test";
import { demo, en, fillLogin, newPerson, openAccountMenu, register } from "./helpers";

test("a job seeker registers, logs out and logs in again", async ({ page }) => {
  const person = newPerson();
  await register(page, person);

  const menu = await openAccountMenu(page, person.name);
  await expect(menu.getByRole("link", { name: en.nav.myApplications })).toBeVisible();
  await menu.getByRole("button", { name: en.auth.logout }).click();
  await page.getByRole("dialog", { name: en.auth.logoutQuestion }).getByRole("button", { name: en.auth.logout }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  // Logged out: a private page asks to log in, and a wrong password does not open it
  await page.goto("/en/my/applications");
  await expect(page).toHaveURL(/\/en\/login\?next=/);
  await fillLogin(page, person.email, "wrong-password-1");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(en.auth.errors.invalidCredentials);
  await page.goto("/en/my/applications");
  await expect(page).toHaveURL(/\/en\/login\?next=/);

  // The right one leads back to the page they wanted
  await fillLogin(page, person.email, person.password);
  await expect(page).toHaveURL("/en/my/applications");
  await expect(page.getByText(en.applications.emptySeeker)).toBeVisible();
});

test("the phone number works as a login, however it is written", async ({ page }) => {
  await page.goto("/en/login");
  await fillLogin(page, "050 111 00 01", demo.password);
  await expect(page).toHaveURL("/en");
  await page.goto("/en/account");
  await expect(page.getByRole("textbox", { name: en.auth.email })).toHaveValue(demo.seeker);
});

test("sign-up explains what is missing and refuses an email that is in use", async ({ page }) => {
  await page.goto("/en/register");
  const form = page.getByRole("main");
  await form.getByRole("textbox", { name: en.auth.name }).fill("Test Person");
  await form.getByRole("textbox", { name: en.auth.email }).fill(demo.seeker);
  await form.getByLabel(en.auth.password).fill("e2e-test-1234");
  await form.getByRole("button", { name: en.auth.submitRegister }).click();
  await expect(form.getByText(en.auth.errors.termsRequired)).toBeVisible();

  await form.getByLabel(en.auth.password).fill("e2e-test-1234");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: en.auth.submitRegister }).click();
  await expect(form.getByText(en.auth.errors.emailTaken)).toBeVisible();
  await expect(page).toHaveURL("/en/register");
});
