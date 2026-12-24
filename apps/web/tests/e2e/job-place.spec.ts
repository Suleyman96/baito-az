import { expect, test, type Page } from "@playwright/test";
import { forgetPostedJobs } from "./db";
import { demo, en, logIn, randomLetters, untilItWorks } from "./helpers";

test.beforeEach(forgetPostedJobs);

// The tests have no Google Maps key, like a site that is set up without one
const w = en.postJob.workplace;

async function choosePlace(page: Page, district: string, village: string) {
  const main = page.getByRole("main");
  await untilItWorks(
    () => main.getByRole("combobox", { name: en.postJob.chooseDistrict }).selectOption({ label: district }),
    () => expect(main.getByRole("combobox", { name: en.postJob.chooseVillage }).getByRole("option", { name: village })).toBeAttached({ timeout: 2000 }),
  );
  await main.getByRole("combobox", { name: en.postJob.chooseVillage }).selectOption({ label: village });
}

test("an employer says that the work is at the company, and moving the job to another village asks again", async ({ page }) => {
  const title = `Shop help ${randomLetters()}`;
  await logIn(page, demo.market);
  await page.goto("/en/jobs/new");
  const main = page.getByRole("main");
  await choosePlace(page, en.districts.qax, "İlisu");
  await main.getByRole("textbox", { name: en.postJob.titleLabel }).fill(title);
  await main.getByRole("radio", { name: en.jobType.PART_TIME }).check({ force: true });
  await main.getByRole("radio", { name: en.categories.sales }).check({ force: true });
  await main.getByRole("textbox", { name: en.postJob.description }).fill("Help in the shop in the evenings.");
  await main.getByRole("textbox", { name: en.postJob.contactPhone }).fill("050 123 45 67");
  // Without a map there is no pin to offer
  await expect(main.getByRole("radio", { name: w.pin })).toHaveCount(0);
  await expect(main.getByRole("radio", { name: w.place })).toBeChecked();
  await main.getByRole("radio", { name: w.company }).check();
  // The preview follows the form
  await expect(main.getByRole("region", { name: en.postJob.previewTitle })).toContainText(title);
  await main.getByRole("button", { name: en.postJob.submit }).click();
  await expect(page.getByRole("status").filter({ hasText: en.myJobs.created })).toBeVisible();

  await main.getByRole("listitem").filter({ hasText: title }).getByRole("link", { name: en.manageJob.edit }).click();
  await expect(page.getByRole("heading", { level: 1, name: en.manageJob.editTitle })).toBeVisible();
  await expect(main.getByRole("radio", { name: w.company })).toBeChecked();
  await choosePlace(page, en.districts.zaqatala, "Car");
  await expect(main.getByText(w.changed)).toBeVisible();
  await expect(main.getByRole("radio", { name: w.place })).toBeChecked();
});

test("an employer without a point reads that the village is used", async ({ page }) => {
  await logIn(page, demo.restaurant);
  await page.goto("/en/jobs/new");
  await expect(page.getByRole("main").getByText(w.onlyPlace)).toBeVisible();
  await expect(page.getByRole("main").getByRole("radio", { name: w.place })).toHaveCount(0);
});

test("a private person's pin is kept in an edit, and the form says that it is approximate", async ({ page }) => {
  await logIn(page, demo.privatePerson);
  await page.goto("/en/my/jobs");
  const main = page.getByRole("main");
  await main.getByRole("listitem").filter({ hasText: "Bağda ağac budama" }).first().getByRole("link", { name: en.manageJob.edit }).click();
  await expect(main.getByRole("radio", { name: w.pinKept })).toBeChecked();
  await expect(main.getByText(w.privateNote)).toBeVisible();
});
