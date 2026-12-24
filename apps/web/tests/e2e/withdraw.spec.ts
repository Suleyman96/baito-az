import { expect, test } from "@playwright/test";
import { demo, en, jobLink, logIn, newPerson, otherPerson, register, searchFor } from "./helpers";

const JOB = "Bağda ağac budama";

test("an accepted job seeker withdraws, the employer sees it, and the job seeker applies again", async ({ page, browser }) => {
  const seeker = newPerson();
  await register(page, seeker);
  await searchFor(page, JOB);
  await jobLink(page, JOB).click();
  await page.getByRole("textbox", { name: en.apply.messageLabel }).fill("I have my own saw");
  await page.getByRole("button", { name: en.apply.submit, exact: true }).click();
  await expect(page.getByText(en.apply.already)).toBeVisible();

  const employer = await otherPerson(browser, page);
  await logIn(employer, demo.privatePerson);
  await employer.goto("/en/my/applications");
  await employer.getByRole("link", { name: seeker.name }).click();
  await expect(employer.getByRole("link", { name: seeker.email })).toBeVisible();
  const answer = employer.getByRole("combobox", { name: en.applications.changeStatus });
  await answer.selectOption({ label: en.applications.status.ACCEPTED });
  await employer.getByRole("button", { name: en.applications.save, exact: true }).click();
  await expect(employer.getByText(en.applications.status.ACCEPTED, { exact: true }).filter({ visible: true }).first()).toBeVisible();

  // The list keeps the saved answer: saving once more must not take it back
  await expect(answer).toHaveValue("ACCEPTED");

  // On the job page: nothing happens before the second step
  await page.reload();
  const main = page.getByRole("main");
  await expect(main).toContainText(en.applications.seekerStatus.ACCEPTED);
  const confirm = main.getByRole("button", { name: en.applications.withdrawConfirm });
  await expect(confirm).toBeHidden();
  await main.getByText(en.applications.withdraw, { exact: true }).click();
  await expect(main.getByText(en.applications.withdrawNote)).toBeVisible();
  await confirm.click();
  await expect(main.getByText(en.apply.withdrawn.split("{date}")[0])).toBeVisible();

  await employer.reload();
  await expect(employer.getByText(en.applications.withdrawnNotice.split("{date}")[0])).toBeVisible();
  await expect(answer).toBeHidden();
  await expect(employer.getByRole("link", { name: seeker.email })).toBeHidden();
  await expect(employer.getByText("I have my own saw")).toBeHidden();

  await main.getByRole("button", { name: en.apply.submit, exact: true }).click();
  await expect(main.getByText(en.apply.already)).toBeVisible();
  await employer.reload();
  await expect(answer).toBeVisible();
  await expect(employer.getByRole("link", { name: seeker.email })).toBeVisible();

  // In the list of applications, with the keyboard
  await page.goto("/en/my/applications");
  const row = main.getByRole("listitem").filter({ hasText: JOB });
  await row.getByText(en.applications.withdraw).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(row.getByRole("button", { name: en.applications.withdrawConfirm })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(row).toContainText(en.applications.seekerStatus.WITHDRAWN);
  await expect(row.getByText(en.applications.withdraw)).toHaveCount(0);

  await employer.context().close();
});
