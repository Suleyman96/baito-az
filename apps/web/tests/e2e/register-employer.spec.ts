import { expect, test, type Page } from "@playwright/test";
import { createUser } from "./db";
import { en, fillLogin, newPerson, newPhone, otherPerson, randomLetters } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const field = (page: Page, name: string) => main(page).getByRole("textbox", { name });
const isEmployer = (page: Page) => main(page).getByRole("radio", { name: en.auth.roleEmployer });
const signUp = (page: Page) => main(page).getByRole("button", { name: en.auth.submitRegister });

test("a company signs up with a phone only, after every mistake was shown at once, and its name is then taken", async ({ page, browser }) => {
  const person = newPerson();
  const company = `Firma ${randomLetters()}`;
  const phone = newPhone();
  const takenPhone = newPhone();
  const taken = await createUser("SEEKER", { phone: `+994${takenPhone.replace(/\D/g, "").slice(1)}` });
  await page.goto("/en/register");
  await expect(field(page, en.auth.companyName)).toBeHidden();
  await isEmployer(page).check({ force: true });
  await field(page, en.auth.name).fill(person.name);
  await field(page, en.auth.companyName).fill(company);
  await field(page, en.auth.phone).fill(takenPhone);
  await field(page, en.auth.email).fill(taken.email);
  await main(page).getByLabel(en.auth.password).fill(person.password);
  await main(page).getByRole("checkbox").check();
  await signUp(page).click();
  await expect(field(page, en.auth.phone)).toHaveAccessibleDescription(en.auth.errors.phoneTaken);
  await expect(field(page, en.auth.email)).toHaveAccessibleDescription(en.auth.errors.emailTaken);
  // Everything but the password is still there
  await expect(isEmployer(page)).toBeChecked();
  await expect(field(page, en.auth.companyName)).toHaveValue(company);
  await expect(main(page).getByRole("checkbox")).toBeChecked();

  await field(page, en.auth.phone).fill(phone);
  await field(page, en.auth.email).fill("");
  await main(page).getByLabel(en.auth.password).fill(person.password);
  await signUp(page).dblclick();
  // Confirming the number is offered first (phone-code.spec.ts)
  await expect(page).toHaveURL("/en/account/confirm-phone?next=%2Fen");
  await page.goto("/en/account");
  await expect(field(page, en.auth.companyName)).toHaveValue(company);

  const other = await otherPerson(browser, page);
  await other.goto("/en/login");
  await fillLogin(other, phone, person.password);
  await expect(other).toHaveURL("/en");
  await other.context().clearCookies();

  await other.goto("/en/register?role=EMPLOYER");
  await field(other, en.auth.name).fill(person.name);
  await field(other, en.auth.companyName).fill(company.toUpperCase());
  await field(other, en.auth.email).fill(newPerson().email);
  await main(other).getByLabel(en.auth.password).fill(person.password);
  await main(other).getByRole("checkbox").check();
  await signUp(other).click();
  await expect(field(other, en.auth.companyName)).toHaveAccessibleDescription(en.auth.errors.companyNameTaken);
  await other.context().close();
});

test("a private person who came to post a job signs up without a business name and gets to the form", async ({ page }) => {
  const person = newPerson();
  await page.goto("/en/jobs/new");
  await expect(page).toHaveURL(/\/en\/register\?role=EMPLOYER&next=/);
  await expect(isEmployer(page)).toBeChecked();
  await field(page, en.auth.name).fill(person.name);
  await field(page, en.auth.email).fill(person.email);
  await main(page).getByLabel(en.auth.password).fill(person.password);
  await main(page).getByRole("checkbox").check();
  await signUp(page).click();
  await expect(page).toHaveURL("/en/jobs/new");
  await expect(field(page, en.postJob.titleLabel)).toBeVisible();
  await page.goto("/en/account");
  await expect(field(page, en.auth.companyName)).toHaveValue("");
});
