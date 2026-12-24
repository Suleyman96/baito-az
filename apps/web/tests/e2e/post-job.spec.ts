import { expect, test } from "@playwright/test";
import { forgetPostedJobs } from "./db";
import { demo, en, jobLink, logIn, otherPerson, randomLetters, searchFor, untilItWorks } from "./helpers";

test.beforeEach(forgetPostedJobs);

test("an employer posts a one-day job, an admin approves it, and it appears in the list until the work is completed", async ({ page, browser }) => {
  const title = `Yard cleaning ${randomLetters()}`;
  // Three days from now, as a date in Baku
  const workDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku" }).format(Date.now() + 3 * 24 * 60 * 60 * 1000);

  await logIn(page, demo.restaurant);
  await page.goto("/en/jobs/new");
  const form = page.getByRole("main");
  await untilItWorks(
    () => form.getByRole("combobox", { name: en.postJob.chooseDistrict }).selectOption({ label: en.districts.qax }),
    () => expect(form.getByRole("combobox", { name: en.postJob.chooseVillage }).getByRole("option", { name: "İlisu" })).toBeAttached({ timeout: 2000 }),
  );
  await form.getByRole("combobox", { name: en.postJob.chooseVillage }).selectOption({ label: "İlisu" });
  // The radio button itself is hidden behind its card
  await form.getByRole("radio", { name: en.jobType.ONE_DAY }).check({ force: true });
  await form.getByRole("textbox", { name: en.postJob.titleLabel }).fill(title);
  await form.getByRole("radio", { name: en.categories.other }).check({ force: true });
  await form.getByLabel(en.postJob.workDate).and(form.locator("[type=date]")).first().fill(workDate);
  await form.getByLabel(en.postJob.startTime).fill("10:00");
  await form.getByRole("spinbutton", { name: en.postJob.durationHours }).fill("5");
  await form.getByRole("spinbutton", { name: en.postJob.workersNeeded }).fill("2");
  await form.getByRole("textbox", { name: en.postJob.payAmount }).fill("40");
  await form.getByRole("textbox", { name: en.postJob.description }).fill("Clear the leaves and branches from a large yard.");
  await form.getByRole("textbox", { name: en.postJob.requirements }).fill("Own gloves\nPhysical strength");
  await form.getByRole("textbox", { name: en.postJob.contactPhone }).fill("050 123 45 67");
  await form.getByRole("button", { name: en.postJob.submit }).click();

  await expect(page.getByRole("status").filter({ hasText: en.myJobs.created })).toBeVisible();
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: title })).toContainText(en.myJobs.status.PENDING);

  const visitor = await otherPerson(browser, page);
  await searchFor(visitor, title);
  await expect(visitor.getByText(en.home.noResults)).toBeVisible();

  const admin = await otherPerson(browser, page);
  await logIn(admin, demo.admin);
  await admin.goto("/en/admin/jobs");
  const waiting = admin.getByRole("main").getByRole("listitem").filter({ hasText: title });
  await expect(waiting).toContainText("Own gloves");
  await waiting.getByRole("button", { name: en.admin.approve, exact: true }).click();
  await expect(waiting).toBeHidden();

  await visitor.goto("/en/jobs?type=ONE_DAY");
  await expect(jobLink(visitor, title)).toContainText("10:00");
  await jobLink(visitor, title).click();
  await expect(visitor.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(visitor.getByRole("main")).toContainText("40");
  await expect(visitor.getByRole("main").getByRole("listitem").filter({ hasText: "Own gloves" })).toBeVisible();

  // Completing cannot be undone, so the first press only explains it
  await page.goto("/en/my/jobs");
  const own = page.getByRole("main").getByRole("listitem").filter({ hasText: title });
  const confirm = own.getByRole("button", { name: en.manageJob.completeConfirm });
  await expect(confirm).toBeHidden();
  await own.locator("summary").filter({ hasText: en.manageJob.complete }).click();
  await expect(own.getByText(en.manageJob.completeFinal)).toBeVisible();
  await expect(own).toContainText(en.myJobs.status.ACTIVE);
  await confirm.click();
  await expect(own).toContainText(en.myJobs.status.COMPLETED);

  await admin.context().close();
  await visitor.context().close();
});
