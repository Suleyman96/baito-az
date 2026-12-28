import { expect, test, type Page } from "@playwright/test";
import { createUser, forgetPostedJobs } from "./db";
import { chooseLikeAPerson, demo, en, logIn, randomLetters, untilItWorks } from "./helpers";
import { serveMap } from "./map-tiles";

test.beforeEach(forgetPostedJobs);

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

test("the first choice of a district, a village and a kind of pay is kept", async ({ page }) => {
  await logIn(page, demo.restaurant);
  await page.goto("/en/jobs/new", { waitUntil: "networkidle" });
  const main = page.getByRole("main");
  const district = main.getByRole("combobox", { name: en.postJob.chooseDistrict });
  const village = main.getByRole("combobox", { name: en.postJob.chooseVillage });
  await chooseLikeAPerson(district, en.districts.qax);
  await expect(village.getByRole("option", { name: "İlisu" })).toBeAttached();
  await expect(district).toHaveValue("qax");
  await chooseLikeAPerson(village, "İlisu");
  await expect(village.getByRole("option", { name: "İlisu" })).toHaveJSProperty("selected", true);

  const seeker = await createUser("SEEKER");
  await page.context().clearCookies();
  await logIn(page, seeker.email, seeker.password);
  await page.goto("/en/my/profile", { waitUntil: "networkidle" });
  const pay = main.getByRole("combobox", { name: en.postJob.payType });
  await chooseLikeAPerson(pay, en.postJob.payDay);
  await expect(pay).toHaveValue("DAY");
});

test("an employer without a point starts with the village and can put a pin", async ({ page }) => {
  await logIn(page, demo.restaurant);
  await page.goto("/en/jobs/new");
  const main = page.getByRole("main");
  await expect(main.getByRole("radio", { name: w.place })).toBeChecked();
  await expect(main.getByText(w.placeHint)).toBeVisible();
  await expect(main.getByRole("radio", { name: w.pin })).toBeVisible();
  await expect(main.getByRole("radio", { name: w.company })).toHaveCount(0);
});

const pinPicker = (page: Page) => page.getByRole("group", { name: w.mapLabel });
const pinOf = async (page: Page) => {
  const value = (name: string) => pinPicker(page).locator(`input[name="${name}"]`).inputValue();
  return { latitude: Number(await value("latitude")), longitude: Number(await value("longitude")) };
};

test("the pin of a job is put with a click, moved with the keyboard, and kept", async ({ page }) => {
  await serveMap(page);
  const title = `Shop help ${randomLetters()}`;
  await logIn(page, demo.restaurant);
  await page.goto("/en/jobs/new");
  const main = page.getByRole("main");
  await choosePlace(page, en.districts.qax, "İlisu");
  await main.getByRole("textbox", { name: en.postJob.titleLabel }).fill(title);
  await main.getByRole("radio", { name: en.jobType.PART_TIME }).check({ force: true });
  await main.getByRole("radio", { name: en.categories.sales }).check({ force: true });
  await main.getByRole("textbox", { name: en.postJob.description }).fill("Help in the shop in the evenings.");
  await main.getByRole("textbox", { name: en.postJob.contactPhone }).fill("050 123 45 67");
  await main.getByRole("radio", { name: w.pin }).check();

  // The map is at the village, and has no pin until the employer puts one
  const map = pinPicker(page).getByRole("region", { name: en.mapControls.map });
  const pin = pinPicker(page).getByRole("button", { name: en.mapControls.pin, exact: true });
  await expect(map).toBeVisible();
  await expect(pin).toHaveCount(0);
  await pinPicker(page).getByRole("button", { name: en.mapPicker.centre }).click();
  const middle = await pinOf(page);
  expect(middle.latitude).toBeCloseTo(41.46, 1);
  expect(middle.longitude).toBeCloseTo(47.06, 1);

  // A click to the north-east of the middle, then the pin itself with the keyboard
  const { width, height } = (await map.boundingBox())!;
  await map.click({ position: { x: width / 2 + 60, y: height / 2 - 60 } });
  await expect.poll(async () => (await pinOf(page)).latitude).toBeGreaterThan(middle.latitude);
  const clicked = await pinOf(page);
  expect(clicked.longitude).toBeGreaterThan(middle.longitude);
  await pin.press("Shift+ArrowUp");
  await expect.poll(async () => (await pinOf(page)).latitude).toBeGreaterThan(clicked.latitude);
  const moved = await pinOf(page);

  await main.getByRole("button", { name: en.postJob.submit }).click();
  await expect(page.getByRole("status").filter({ hasText: en.myJobs.created })).toBeVisible();
  await main.getByRole("listitem").filter({ hasText: title }).getByRole("link", { name: en.manageJob.edit }).click();
  await expect(main.getByRole("radio", { name: w.pin })).toBeChecked();
  await expect(pin).toBeVisible();
  expect(await pinOf(page)).toEqual(moved);
  await pinPicker(page).getByRole("button", { name: en.account.clearLocation }).click();
  await expect(pin).toHaveCount(0);
  expect(await pinOf(page)).toEqual({ latitude: 0, longitude: 0 });
});

test("a private person's pin is kept in an edit, and the form says that it is approximate", async ({ page }) => {
  await logIn(page, demo.privatePerson);
  await page.goto("/en/my/jobs");
  const main = page.getByRole("main");
  await main.getByRole("listitem").filter({ hasText: "Bağda ağac budama" }).first().getByRole("link", { name: en.manageJob.edit }).click();
  await expect(main.getByRole("radio", { name: w.pin })).toBeChecked();
  // Also when the map cannot open
  await expect(main.getByText(w.mapUnavailable)).toBeVisible();
  expect((await pinOf(page)).latitude).toBeCloseTo(41.63, 1);
  await expect(main.getByText(w.privateNote)).toBeVisible();
});
