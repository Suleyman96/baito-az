import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { accountDetails, demo, en, fillLogin, jobLink, logIn, newPerson, newPhone, randomLetters, register, searchFor, untilItWorks } from "./helpers";

// A slow connection: the page is there, its scripts are not yet. A form sent now has to wait for them, once

/** Holds the page's scripts back until the returned function is called. Counts what is posted. */
async function holdScripts(page: Page) {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await arrived;
    await route.continue();
  });
  const posts: string[] = [];
  page.on("request", (request) => request.method() === "POST" && posts.push(request.url()));
  return { arrive, posts };
}

/** Sends the form twice, as people do when nothing seems to happen, and checks that it waits. */
async function pressEarly(page: Page, button: string, posts: string[]) {
  const submit = page.getByRole("main").getByRole("button", { name: button, exact: true });
  const address = page.url();
  await submit.click();
  await expect(page.locator('form[aria-busy="true"]')).toBeVisible();
  await submit.click();
  expect(posts).toEqual([]);
  expect(page.url()).toBe(address);
}

const open = (page: Page, address: string) => page.goto(address, { waitUntil: "commit" });

test("a login sent before the scripts arrive says what is wrong, and works", async ({ page }) => {
  const { arrive, posts } = await holdScripts(page);
  const main = page.getByRole("main");
  await open(page, "/en/login");
  await main.getByRole("textbox", { name: en.auth.identifier }).fill(newPerson().email);
  const email = await main.getByRole("textbox", { name: en.auth.identifier }).inputValue();
  await main.getByLabel(en.auth.password).fill("not-the-password-1");
  await pressEarly(page, en.auth.submitLogin, posts);
  arrive();
  await expect(main.getByRole("alert")).toHaveText(en.auth.errors.invalidCredentials);
  await expect(main.getByRole("textbox", { name: en.auth.identifier })).toHaveValue(email);
  await expect(main.getByLabel(en.auth.password)).toHaveValue("");
  await expect(page).toHaveURL("/en/login");
  expect(posts).toHaveLength(1);
  await expect(page.locator('form[aria-busy="true"]')).toHaveCount(0);

  await fillLogin(page, demo.seeker, demo.password);
  await expect(page).toHaveURL("/en");
});

test("a sign-up sent before the scripts arrive keeps what was typed", async ({ page }) => {
  const { arrive, posts } = await holdScripts(page);
  const form = page.getByRole("main");
  await open(page, "/en/register");
  await form.getByRole("textbox", { name: en.auth.name }).fill("Early Person");
  await form.getByRole("textbox", { name: en.auth.email }).fill("not-an-address");
  await form.getByLabel(en.auth.password).fill("e2e-test-1234");
  await form.getByRole("checkbox").check();
  await pressEarly(page, en.auth.submitRegister, posts);
  arrive();
  const email = form.getByRole("textbox", { name: en.auth.email });
  await expect(email).toHaveAccessibleDescription(en.auth.errors.emailInvalid);
  await expect(email).toHaveValue("not-an-address");
  await expect(form.getByRole("textbox", { name: en.auth.name })).toHaveValue("Early Person");
  await expect(form.getByLabel(en.auth.password)).toHaveValue("");
  await expect(page).toHaveURL("/en/register");
  expect(posts).toHaveLength(1);
});

test("a new phone sent before the scripts arrive is kept, and then the password is asked for", async ({ page }) => {
  const person = newPerson();
  await register(page, person);
  const { arrive, posts } = await holdScripts(page);
  const form = accountDetails(page);
  const number = newPhone();
  await open(page, "/en/account");
  await form.getByRole("textbox", { name: en.auth.phone }).fill(number);
  const submit = form.getByRole("button", { name: en.account.save });
  await submit.click();
  await expect(page.locator('form[aria-busy="true"]')).toBeVisible();
  expect(posts).toEqual([]);
  arrive();
  const password = form.getByLabel(en.account.currentPassword);
  await expect(password).toHaveAccessibleDescription(en.auth.errors.currentPasswordRequired);
  await expect(form.getByRole("textbox", { name: en.auth.phone })).toHaveValue(number);
  await password.fill(person.password);
  await submit.click();
  await expect(form.getByRole("status")).toContainText(en.account.saved);
});

test("an application sent before the scripts arrive is sent once", async ({ page }) => {
  await register(page, newPerson());
  await searchFor(page, "Ofisiant");
  const address = (await jobLink(page, "Ofisiant").first().getAttribute("href"))!;
  const { arrive, posts } = await holdScripts(page);
  await open(page, address);
  await page.getByRole("textbox", { name: en.apply.messageLabel }).fill("Sent on a slow connection");
  await pressEarly(page, en.apply.submit, posts);
  arrive();
  await expect(page.getByText(en.apply.already)).toBeVisible();
  expect(posts).toHaveLength(1);
});

test("a job posted before the scripts arrive says what is missing and keeps the rest", async ({ page }) => {
  await logIn(page, demo.restaurant);
  const { arrive, posts } = await holdScripts(page);
  const form = page.getByRole("main");
  await open(page, "/en/jobs/new");
  await form.getByRole("radio", { name: en.jobType.PART_TIME }).check({ force: true });
  await form.getByRole("textbox", { name: en.postJob.titleLabel }).fill("Early gardener");
  await form.getByRole("radio", { name: en.categories.other }).check({ force: true });
  await form.getByRole("textbox", { name: en.postJob.description }).fill("Water the plants every morning.");
  await pressEarly(page, en.postJob.submit, posts);
  arrive();
  await expect(form.getByText(en.postJob.errors.locationRequired)).toBeVisible();
  await expect(form.getByRole("textbox", { name: en.postJob.titleLabel })).toHaveValue("Early gardener");
  await expect(form.getByRole("textbox", { name: en.postJob.description })).toHaveValue("Water the plants every morning.");
  await expect(form.getByRole("radio", { name: en.categories.other })).toBeChecked();
  await expect(form.getByRole("radio", { name: en.jobType.PART_TIME })).toBeChecked();
  await expect(page).toHaveURL("/en/jobs/new");
  expect(posts).toHaveLength(1);
});

const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

test("photos chosen before the scripts arrive are in the job that is sent early", async ({ page }) => {
  const title = `Early photos ${randomLetters()}`;
  await logIn(page, demo.restaurant);
  // A copy, so that every other field is filled in
  await page.goto("/en/my/jobs");
  const copy = await page.getByRole("main").getByRole("listitem").filter({ hasText: "Ofisiant" }).first().getByRole("link", { name: en.manageJob.duplicate }).getAttribute("href");
  const { arrive, posts } = await holdScripts(page);
  const form = page.getByRole("main");
  await open(page, copy!);
  // The only field that a copy leaves empty
  await form.locator("[name=workDate]").fill(inDays(7));
  await form.getByRole("textbox", { name: en.postJob.titleLabel }).fill(title);
  const photo = (color: string) => sharp({ create: { width: 1200, height: 900, channels: 3, background: color } }).jpeg().toBuffer();
  await form.getByLabel(en.upload.addImages).setInputFiles([
    { name: "one.jpg", mimeType: "image/jpeg", buffer: await photo("#c33") },
    { name: "two.jpg", mimeType: "image/jpeg", buffer: await photo("#3c3") },
  ]);
  await pressEarly(page, en.postJob.submit, posts);
  arrive();
  await expect(page.getByRole("status").filter({ hasText: en.myJobs.created })).toBeVisible();
  const jobs = page.getByRole("main").getByRole("listitem").filter({ hasText: title });
  await expect(jobs).toHaveCount(1);
  await jobs.getByRole("link", { name: en.manageJob.edit }).click();
  await expect(page.getByRole("group", { name: en.upload.imagesTitle }).locator('img[src^="/api/images/"]')).toHaveCount(2);
});

test("a form sent early with a photo that is refused stays open and says so", async ({ page }) => {
  await logIn(page, demo.restaurant);
  await page.goto("/en/my/jobs");
  const copy = await page.getByRole("main").getByRole("listitem").filter({ hasText: "Ofisiant" }).first().getByRole("link", { name: en.manageJob.duplicate }).getAttribute("href");
  const { arrive, posts } = await holdScripts(page);
  const form = page.getByRole("main");
  await open(page, copy!);
  // The only field that a copy leaves empty
  await form.locator("[name=workDate]").fill(inDays(7));
  await form.getByLabel(en.upload.addImages).setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") });
  await pressEarly(page, en.postJob.submit, posts);
  arrive();
  await expect(form.getByText(en.upload.imageType)).toBeVisible();
  await expect(page.locator('form[aria-busy="true"]')).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/en/jobs/new");
});

const villages = (page: Page) => page.getByRole("main").getByRole("combobox", { name: en.postJob.chooseVillage });
const pickDistrict = (page: Page, name: string) => page.getByRole("main").getByRole("combobox", { name: en.postJob.chooseDistrict }).selectOption({ label: name });

test("a district picked before the scripts arrive gets its villages", async ({ page }) => {
  await logIn(page, demo.restaurant);
  const { arrive } = await holdScripts(page);
  await open(page, "/en/jobs/new");
  await pickDistrict(page, en.districts.qax);
  await expect(villages(page).getByRole("option")).toHaveCount(1);
  arrive();
  await villages(page).selectOption({ label: "İlisu" });
  await expect(page.getByRole("main").getByRole("combobox", { name: en.postJob.chooseDistrict })).toHaveValue("qax");
});

test("a district that the browser puts back has its villages, and a slow list says that it is loading", async ({ page }) => {
  await logIn(page, demo.restaurant);
  await page.goto("/en/jobs/new", { waitUntil: "networkidle" });
  let answer = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/districts/*/locations", async (route) => {
    await answered;
    await route.continue();
  });
  await pickDistrict(page, en.districts.qax);
  await expect(villages(page).getByRole("option")).toHaveText([en.home.loading]);
  answer();
  await expect(villages(page).getByRole("option", { name: "İlisu" })).toBeAttached();

  // Another document, so the page is loaded again on the way back
  await page.goto("/robots.txt");
  await page.goBack();
  const district = page.getByRole("main").getByRole("combobox", { name: en.postJob.chooseDistrict });
  await expect(district).toBeVisible();
  // Not every browser keeps the choice; if it is shown, its villages are there
  if ((await district.inputValue()) === "") await pickDistrict(page, en.districts.qax);
  await villages(page).selectOption({ label: "İlisu" });
});

/** Something else in the header, as an extension may put there: React does not recognise the page and draws it anew */
const disturb = (page: Page) => page.evaluate(() => document.querySelector("header > div")!.prepend(document.createElement("aside")));

test("what was filled in early is still there when React draws the page anew", async ({ page }) => {
  await logIn(page, demo.restaurant);
  const { arrive } = await holdScripts(page);
  const redrawn = page.waitForEvent("pageerror", (error) => error.message.includes("418"));
  const form = page.getByRole("main");
  await open(page, "/en/jobs/new");
  await form.getByRole("radio", { name: en.jobType.PART_TIME }).check({ force: true });
  await form.getByRole("textbox", { name: en.postJob.titleLabel }).fill("Early gardener");
  await form.getByRole("radio", { name: en.categories.other }).check({ force: true });
  await form.getByRole("textbox", { name: en.postJob.description }).fill("Water the plants every morning.");
  await pickDistrict(page, en.districts.qax);
  await form.getByLabel(en.upload.addImages).setInputFiles({
    name: "one.jpg",
    mimeType: "image/jpeg",
    buffer: await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#c33" } }).jpeg().toBuffer(),
  });
  await disturb(page);
  arrive();
  await redrawn;
  await expect(form.getByRole("textbox", { name: en.postJob.titleLabel })).toHaveValue("Early gardener");
  await expect(form.getByRole("textbox", { name: en.postJob.description })).toHaveValue("Water the plants every morning.");
  await expect(form.getByRole("radio", { name: en.categories.other })).toBeChecked();
  await expect(form.getByRole("radio", { name: en.jobType.PART_TIME })).toBeChecked();
  await expect(page.getByRole("group", { name: en.upload.imagesTitle }).getByRole("button", { name: en.upload.removeImage })).toHaveCount(1);
  // React knows the district too: its villages came
  await villages(page).selectOption({ label: "İlisu" });
  await expect(form.getByRole("combobox", { name: en.postJob.chooseDistrict })).toHaveValue("qax");
  // And the preview shows the title
  await expect(form.getByText("Early gardener")).toBeVisible();
});

test("a login filled in early works when React draws the page anew", async ({ page }) => {
  const { arrive } = await holdScripts(page);
  const redrawn = page.waitForEvent("pageerror", (error) => error.message.includes("418"));
  const main = page.getByRole("main");
  await open(page, "/en/login");
  await main.getByRole("textbox", { name: en.auth.identifier }).fill(demo.seeker);
  await main.getByLabel(en.auth.password).fill(demo.password);
  await disturb(page);
  arrive();
  await redrawn;
  await expect(main.getByRole("textbox", { name: en.auth.identifier })).toHaveValue(demo.seeker);
  await expect(main.getByLabel(en.auth.password)).toHaveValue(demo.password);
  await main.getByRole("button", { name: en.auth.submitLogin, exact: true }).click();
  await expect(page).toHaveURL("/en");
});

test("a photo chosen early is not put back once it has been saved", async ({ page }) => {
  await register(page, newPerson());
  const { arrive } = await holdScripts(page);
  const main = page.getByRole("main");
  await open(page, "/en/account");
  const buffer = await sharp({ create: { width: 600, height: 600, channels: 3, background: "#36c" } }).jpeg().toBuffer();
  const choose = () => main.getByLabel(en.upload.choosePhoto).or(main.getByLabel(en.upload.changePhoto)).setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer });
  await choose();
  arrive();
  const chosen = main.locator('img[src^="blob:"]');
  await untilItWorks(choose, () => expect(chosen).toBeVisible({ timeout: 500 }));
  await main.locator("form").filter({ has: page.locator('input[name="avatar"]') }).getByRole("button", { name: en.account.save }).click();
  await expect(main.locator('img[src^="/api/images/"]')).toBeVisible();
  // As long as early fields are watched
  await page.waitForTimeout(1500);
  await expect(chosen).toHaveCount(0);
});
