import { expect, test, type Page } from "@playwright/test";
import { createUser, phoneCode } from "./db";
import { accountDetails, en, fillLogin, logIn, newPerson, newPhone } from "./helpers";

const t = en.phoneCode;
const main = (page: Page) => page.getByRole("main");
const codeField = (page: Page) => main(page).getByRole("textbox", { name: t.code });
const stored = (phone: string) => `+994${phone.replace(/\D/g, "").slice(1)}`;

test("a code from WhatsApp sets a new password for someone without email", async ({ page }) => {
  const phone = newPhone();
  const user = await createUser("SEEKER", { email: null, phone: stored(phone) });
  await page.goto("/en/forgot-password");
  await main(page).getByRole("link", { name: t.getCode }).click();
  await expect(page).toHaveURL("/en/forgot-password/whatsapp");
  await expect(main(page).getByRole("link", { name: t.open })).toHaveAttribute("href", `https://wa.me/15550000000?text=${encodeURIComponent(t.message)}`);

  const code = await phoneCode(user, stored(phone));
  const field = main(page).getByRole("textbox", { name: t.phone });
  await field.fill(phone);
  await codeField(page).fill("12");
  await main(page).getByRole("button", { name: t.next }).click();
  await expect(codeField(page)).toHaveAccessibleDescription(t.codeInvalid);
  await codeField(page).fill(code === "000000" ? "000001" : "000000");
  await main(page).getByRole("button", { name: t.next }).click();
  await expect(codeField(page)).toHaveAccessibleDescription(t.errors.codeWrong);
  await expect(field).toHaveValue(phone);
  await codeField(page).fill(code);
  await main(page).getByRole("button", { name: t.next }).click();

  await main(page).getByLabel(en.passwordReset.newPassword).fill("e2e-changed-5678");
  await main(page).getByRole("button", { name: en.passwordReset.submitReset }).click();
  await expect(page).toHaveURL("/en/login?reset=1");
  await page.goto("/en/login");
  await fillLogin(page, phone, "e2e-changed-5678");
  await expect(page).toHaveURL("/en");
  // The number is confirmed by it, so nothing is left to remind of
  await expect(main(page).getByRole("note").filter({ hasText: t.reminder })).toHaveCount(0);
});

test("the number is confirmed after signing up or later, and a new one asks again", async ({ page }) => {
  const person = newPerson();
  const phone = newPhone();
  await page.goto("/en/register?next=/en/jobs");
  await main(page).getByRole("textbox", { name: en.auth.name }).fill(person.name);
  await main(page).getByRole("textbox", { name: en.auth.phone }).fill(phone);
  await main(page).getByLabel(en.auth.password).fill(person.password);
  await main(page).getByRole("checkbox").check();
  await main(page).getByRole("button", { name: en.auth.submitRegister }).click();
  await expect(main(page).getByRole("heading", { name: t.confirmTitle })).toBeVisible();
  await expect(main(page).getByText(t.confirmText.replace("{phone}", stored(phone)))).toBeVisible();
  await main(page).getByRole("link", { name: t.later }).click();
  await expect(page).toHaveURL("/en/jobs");

  await main(page).getByRole("note").getByRole("link", { name: t.confirm }).click();
  await expect(page).toHaveURL("/en/account/confirm-phone");
  await codeField(page).fill(await phoneCode({}, stored(phone)));
  await main(page).getByRole("button", { name: t.confirm }).click();
  await expect(page).toHaveURL("/en/account");
  await expect(main(page).getByText(t.confirmed.replace("{phone}", stored(phone)))).toBeVisible();
  // The layout's reminder goes at once, without loading the page anew
  await expect(main(page).getByText(t.reminder)).toBeHidden();

  const other = newPhone();
  await accountDetails(page).getByRole("textbox", { name: en.auth.phone }).fill(other);
  await accountDetails(page).getByLabel(en.account.currentPassword).fill(person.password);
  await accountDetails(page).getByRole("button", { name: en.account.save }).click();
  await expect(main(page).getByText(t.notConfirmed.replace("{phone}", stored(other)))).toBeVisible();
});

test("an account with an email and a number never confirmed is sent to the email", async ({ page }) => {
  const phone = newPhone();
  const user = await createUser("SEEKER", { phone: stored(phone) });
  await logIn(page, user.email, user.password);
  await page.context().clearCookies();
  await page.goto("/en/forgot-password/whatsapp");
  await main(page).getByRole("textbox", { name: t.phone }).fill(phone);
  await codeField(page).fill(await phoneCode(user, stored(phone)));
  await main(page).getByRole("button", { name: t.next }).click();
  await expect(main(page).getByRole("alert")).toHaveText(t.errors.useEmail);
});

test("nobody but Meta can report messages", async ({ request }) => {
  expect((await request.post("/api/whatsapp", { data: { entry: [] } })).status()).toBe(401);
  expect((await request.get("/api/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1")).status()).toBe(403);
});

test("someone signs up with a WhatsApp number from abroad, confirms it and decides who sees it", async ({ page }) => {
  const person = newPerson();
  const number = `+90532${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;
  await page.goto("/en/register");
  await main(page).getByRole("textbox", { name: en.auth.name }).fill(person.name);
  const field = main(page).getByRole("textbox", { name: en.auth.whatsappPhone });
  await field.fill("532 123 45 67");
  await main(page).getByLabel(en.auth.password).fill(person.password);
  await expect(field).toHaveAccessibleDescription(en.auth.errors.whatsappInvalid);
  await field.fill(number);
  await main(page).getByRole("checkbox").check();
  await main(page).getByRole("button", { name: en.auth.submitRegister }).click();
  await expect(main(page).getByText(t.confirmText.replace("{phone}", number))).toBeVisible();
  await codeField(page).fill(await phoneCode({}, number));
  await main(page).getByRole("button", { name: t.confirm }).click();
  await expect(page).toHaveURL("/en");

  await page.goto("/en/account");
  const section = main(page).locator("#whatsapp");
  await expect(section.getByText(t.confirmed.replace("{phone}", number))).toBeVisible();
  const shown = section.getByRole("checkbox", { name: en.account.whatsappShown });
  await expect(shown).not.toBeChecked();
  await shown.check();
  // Not a new number, so no password
  await expect(section.getByLabel(en.account.currentPassword)).toHaveCount(0);
  await section.getByRole("button", { name: en.account.save }).click();
  await expect(section.getByRole("status")).toBeVisible();
  await page.reload();
  await expect(shown).toBeChecked();
});
