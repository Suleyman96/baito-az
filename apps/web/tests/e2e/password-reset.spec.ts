import { expect, test, type Page } from "@playwright/test";
import { createUser, resetLink } from "./db";
import { demo, en, fillLogin, logIn, newPhone, otherPerson } from "./helpers";

const r = en.passwordReset;
const NEW_PASSWORD = "e2e-changed-5678";
const main = (page: Page) => page.getByRole("main");
const newPassword = (page: Page) => main(page).getByLabel(r.newPassword);
const save = (page: Page) => main(page).getByRole("button", { name: r.submitReset });
const isDead = (page: Page) => expect(main(page).getByRole("alert")).toContainText(r.invalidTitle);

test("asking for a link checks the email and answers the same for an unknown one", async ({ page }) => {
  const user = await createUser("SEEKER");
  for (const email of [user.email, `unknown-${user.email}`]) {
    await page.goto("/en/login");
    await main(page).getByRole("link", { name: r.forgotLink }).click();
    await expect(page).toHaveURL("/en/forgot-password");
    const field = main(page).getByRole("textbox", { name: en.auth.email });
    await field.fill("not-an-email");
    await main(page).getByRole("button", { name: r.submitRequest }).click();
    await expect(field).toHaveAccessibleDescription(en.auth.errors.emailInvalid);
    await field.fill(email);
    await main(page).getByRole("button", { name: r.submitRequest }).click();
    await expect(main(page).getByRole("status")).toHaveText(r.sentText.replace("{email}", email).replace("{minutes}", "60"));
  }
});

test("a reset link works once, logs out everywhere and ends the old password", async ({ page, browser }) => {
  const user = await createUser("SEEKER");
  const device = await otherPerson(browser, page);
  await logIn(device, user.email, user.password);
  const link = await resetLink(user, 60);
  const secondTab = await page.context().newPage();
  await Promise.all([page.goto(link), secondTab.goto(link)]);

  await newPassword(page).fill("onlyletters");
  await save(page).click();
  await expect(newPassword(page)).toHaveAccessibleDescription(en.auth.passwordHint);
  await newPassword(page).fill(NEW_PASSWORD);
  await save(page).dblclick();
  await expect(page).toHaveURL("/en/login?reset=1");
  await expect(main(page).getByRole("status")).toHaveText(r.doneNotice);

  await newPassword(secondTab).fill("e2e-another-9012");
  await save(secondTab).click();
  await isDead(secondTab);
  await secondTab.goto(link);
  await isDead(secondTab);

  await device.goto("/en/my/applications");
  await expect(device).toHaveURL(/\/en\/login\?next=/);
  await fillLogin(device, user.email, user.password);
  await expect(main(device).getByRole("alert")).toHaveText(en.auth.errors.invalidCredentials);
  await fillLogin(device, user.email, NEW_PASSWORD);
  await expect(device).toHaveURL("/en/my/applications");
  await device.context().close();
});

test("an expired link says so and leads to a new one, also when it expires while the page is open", async ({ page }) => {
  const user = await createUser("SEEKER");
  await page.goto(await resetLink(user, -1));
  await isDead(page);
  await expect(newPassword(page)).toBeHidden();
  await main(page).getByRole("link", { name: r.requestNew }).click();
  await expect(page).toHaveURL("/en/forgot-password");

  await page.goto(await resetLink(user, 0.1));
  await newPassword(page).fill(NEW_PASSWORD);
  await page.waitForTimeout(6500);
  await save(page).click();
  await isDead(page);
});

test("an admin makes a link for someone with a phone only; a newer link ends it", async ({ page, browser }) => {
  const phone = newPhone();
  const user = await createUser("SEEKER", { email: null, phone: `+994${phone.replace(/\D/g, "").slice(1)}` });
  await logIn(page, demo.admin);
  // As the admin hears it on the phone
  await page.goto(`/en/admin/users?q=${encodeURIComponent(phone)}`);
  const row = main(page).getByRole("listitem").filter({ hasText: user.name });
  const link = row.getByRole("textbox", { name: en.admin.resetLink.label });
  const create = row.getByRole("button", { name: en.admin.resetLink.create });
  await create.click();
  await expect(link).toHaveValue(/\/en\/reset-password\?token=/);
  const first = await link.inputValue();
  await create.click();
  await expect(link).not.toHaveValue(first);

  const person = await otherPerson(browser, page);
  await person.goto(first);
  await isDead(person);
  await person.goto(await link.inputValue());
  await newPassword(person).fill(NEW_PASSWORD);
  await save(person).click();
  await expect(person).toHaveURL("/en/login?reset=1");
  await person.goto("/en/login");
  await fillLogin(person, phone, NEW_PASSWORD);
  await expect(person).toHaveURL("/en");
  await person.context().close();
});
