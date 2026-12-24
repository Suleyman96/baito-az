import { expect, test } from "@playwright/test";
import { accountDetails, demo, en, fillLogin, newPerson, newPhone, openAccountMenu, register } from "./helpers";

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
  // The message belongs to its field, also for a screen reader
  const email = form.getByRole("textbox", { name: en.auth.email });
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription(en.auth.errors.emailTaken);
  await expect(page).toHaveURL("/en/register");
});

test("sign-up says that a password is too long, not too short", async ({ page }) => {
  await page.goto("/en/register");
  const form = page.getByRole("main");
  const password = form.getByLabel(en.auth.password);
  await form.getByRole("textbox", { name: en.auth.name }).fill("Test Person");
  await form.getByRole("textbox", { name: en.auth.email }).fill(newPerson().email);
  // 40 letters, but 2 bytes each: more than the 72 bytes that can be kept
  await password.fill(`${"ə".repeat(39)}1`);
  // Shown when the field is left. The message moves the checkbox down, and the click that made it appear still counts
  await form.getByRole("checkbox").scrollIntoViewIfNeeded();
  const box = (await form.getByRole("checkbox").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // A real press takes a moment
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(password).toHaveAccessibleDescription(en.auth.errors.passwordLong);
  await expect(form.getByRole("checkbox")).toBeChecked();
  await form.getByRole("button", { name: en.auth.submitRegister }).click();
  await expect(password).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL("/en/register");
});

test("too many sign-ups are refused with a message for the whole form, not for the email", async ({ page }) => {
  await page.goto("/en/register");
  const form = page.getByRole("main");
  const email = form.getByRole("textbox", { name: en.auth.email });
  const refused = form.getByRole("alert").filter({ hasText: en.auth.errors.tooManyRequests });
  await form.getByRole("textbox", { name: en.auth.name }).fill("Test Person");
  await email.fill(demo.restaurant);
  // Ten attempts an hour for one address; the other screen size may have used some of them
  for (let attempt = 1; attempt <= 11 && !(await refused.isVisible()); attempt++) {
    await form.getByLabel(en.auth.password).fill("e2e-test-1234");
    await form.getByRole("checkbox").check();
    const answered = page.waitForResponse((response) => response.request().method() === "POST");
    await form.getByRole("button", { name: en.auth.submitRegister }).click();
    await (await answered).finished();
    await expect(form.getByRole("button", { name: en.auth.submitRegister })).toBeEnabled();
    await expect(refused.or(form.getByText(en.auth.errors.emailTaken))).toBeVisible();
  }
  await expect(refused).toBeVisible();
  await expect(email).not.toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveValue(demo.restaurant);
});

test("a new phone needs the current password, other changes do not", async ({ page }) => {
  const person = newPerson();
  await register(page, person);
  await page.goto("/en/account");
  const form = accountDetails(page);
  const phone = form.getByRole("textbox", { name: en.auth.phone });
  const password = form.getByLabel(en.account.currentPassword);
  const save = form.getByRole("button", { name: en.account.save });
  await form.getByRole("textbox", { name: en.auth.name }).fill(`${person.name} Changed`);
  await expect(password).toBeHidden();
  await save.click();
  await expect(form.getByRole("status")).toContainText(en.account.saved);

  const number = newPhone();
  await phone.fill(number);
  await expect(password).toBeVisible();
  await save.click();
  await expect(password).toHaveAccessibleDescription(en.auth.errors.currentPasswordRequired);
  await password.fill("wrong-password-1");
  await save.click();
  await expect(password).toHaveAccessibleDescription(en.auth.errors.currentPasswordWrong);
  await expect(password).toHaveValue("");
  await expect(phone).toHaveValue(number);
  await password.fill(person.password);
  await save.click();
  await expect(form.getByRole("status")).toContainText(en.account.saved);
  await expect(password).toBeHidden();

  // The same number written differently is no change; removing it is one
  await phone.fill(number.replaceAll(" ", ""));
  await expect(password).toBeHidden();
  await phone.fill("");
  await expect(password).toBeVisible();
});

test("the work profile asks for the password with a new phone, and keeps what was typed", async ({ page }) => {
  const person = newPerson();
  await register(page, person);
  await page.goto("/en/my/profile");
  const form = page.getByRole("main");
  const password = form.getByLabel(en.account.currentPassword);
  await form.locator("[name=bio]").fill("Hard-working");
  await expect(password).toBeHidden();
  await form.getByRole("textbox", { name: en.workerProfile.phone }).fill(newPhone());
  await expect(password).toBeVisible();
  await form.getByRole("button", { name: en.workerProfile.save }).click();
  await expect(password).toHaveAccessibleDescription(en.auth.errors.currentPasswordRequired);
  await expect(form.locator("[name=bio]")).toHaveValue("Hard-working");
});
