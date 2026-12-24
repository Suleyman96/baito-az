import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { forgetPostedJobs } from "./db";
import { demo, en, logIn, newPerson, otherPerson, randomLetters, register, untilItWorks } from "./helpers";

test.beforeEach(forgetPostedJobs);

const photo = (color: string) => sharp({ create: { width: 1200, height: 900, channels: 3, background: color } }).jpeg().toBuffer();
const STORAGE = /\/api\/local-files\//;

/** The browser's requests that carry a file straight to storage */
function sentToStorage(page: Page) {
  const sent: string[] = [];
  page.on("request", (request) => STORAGE.test(request.url()) && sent.push(request.method()));
  return sent;
}

/** Every picture inside has really loaded */
const loaded = (place: Locator) => place.locator('img[src^="/api/images/"]').evaluateAll((images) => images.length > 0 && images.every((image) => (image as HTMLImageElement).naturalWidth > 0));

test("a profile photo goes straight to storage and everyone sees it", async ({ page, browser }) => {
  await register(page, newPerson());
  await page.goto("/en/account");
  const sent = sentToStorage(page);
  const main = page.getByRole("main");
  await untilItWorks(
    async () => main.getByLabel(en.upload.choosePhoto).or(main.getByLabel(en.upload.changePhoto)).setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: await photo("#36c") }),
    () => expect(main.locator('img[src^="blob:"]')).toBeVisible({ timeout: 2000 }),
  );
  await main.locator("form").filter({ has: page.locator('input[name="avatar"]') }).getByRole("button", { name: en.account.save }).click();
  await expect(main.getByRole("button", { name: en.upload.removePhoto })).toBeVisible();
  expect(sent).toEqual(["PUT"]);
  await expect.poll(() => loaded(main)).toBe(true);
  const address = await main.locator('img[src^="/api/images/"]').first().getAttribute("src");
  const visitor = await otherPerson(browser, page);
  expect((await visitor.request.get(address!)).status()).toBe(200);
  await visitor.context().close();
});

test("a file that is no CV is refused with a reason, and a CV over the server's request limit arrives", async ({ page }) => {
  await register(page, newPerson());
  await page.goto("/en/account");
  const main = page.getByRole("main");
  const choose = (name: string, buffer: Buffer) => main.locator('input[name="resume"]').setInputFiles({ name, mimeType: "application/pdf", buffer });
  await untilItWorks(
    () => choose("fake.pdf", Buffer.from("<html><script>alert(1)</script></html>")),
    () => expect(main.getByText(en.resume.errors.resumeType)).toBeVisible({ timeout: 3000 }),
  );
  const sent = sentToStorage(page);
  await choose("large.pdf", Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(4.9 * 1024 * 1024, 32)]));
  await expect(main.getByText("large.pdf")).toBeVisible();
  expect(sent).toEqual(["PUT"]);
});

test("a small CV still arrives when storage cannot be reached from the browser", async ({ page }) => {
  await register(page, newPerson());
  await page.route(STORAGE, (route) => route.abort());
  await page.goto("/en/account");
  const main = page.getByRole("main");
  await untilItWorks(
    () => main.locator('input[name="resume"]').setInputFiles({ name: "small.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") }),
    () => expect(main.getByText("small.pdf")).toBeVisible({ timeout: 3000 }),
  );
});

test("a job's photos are sent while the form is filled in, and wait for a slow connection", async ({ page }) => {
  const title = `Photo cleaning ${randomLetters()}`;
  await logIn(page, demo.restaurant);
  await page.goto("/en/jobs/new");
  const sent = sentToStorage(page);
  let release = () => {};
  const slow = new Promise<void>((resolve) => (release = resolve));
  await page.route(STORAGE, async (route) => {
    await slow;
    await route.continue();
  });
  const form = page.getByRole("main");
  await untilItWorks(
    () => form.getByRole("combobox", { name: en.postJob.chooseDistrict }).selectOption({ label: en.districts.qax }),
    () => expect(form.getByRole("combobox", { name: en.postJob.chooseVillage }).getByRole("option", { name: "İlisu" })).toBeAttached({ timeout: 2000 }),
  );
  await form.getByRole("combobox", { name: en.postJob.chooseVillage }).selectOption({ label: "İlisu" });
  await form.getByLabel(en.upload.addImages).setInputFiles([
    { name: "one.jpg", mimeType: "image/jpeg", buffer: await photo("#c33") },
    { name: "two.jpg", mimeType: "image/jpeg", buffer: await photo("#3c3") },
  ]);
  await expect(form.getByText(en.upload.uploading, { exact: true })).toBeVisible();
  await form.getByRole("textbox", { name: en.postJob.titleLabel }).fill(title);
  await form.getByRole("radio", { name: en.jobType.PART_TIME }).check({ force: true });
  await form.getByRole("radio", { name: en.categories.other }).check({ force: true });
  await form.getByRole("textbox", { name: en.postJob.description }).fill("Clear the leaves and branches from a large yard.");
  await form.getByRole("textbox", { name: en.postJob.contactPhone }).fill("050 123 45 67");
  await form.getByRole("button", { name: en.postJob.submit }).click();
  await expect(page).toHaveURL("/en/jobs/new");
  release();

  await expect(page.getByRole("status").filter({ hasText: en.myJobs.created })).toBeVisible();
  expect(sent).toEqual(["PUT", "PUT"]);
  await page.getByRole("main").getByRole("listitem").filter({ hasText: title }).getByRole("link", { name: en.manageJob.edit }).click();
  // By role: the list with its own pictures stays in the page, hidden
  const photos = page.getByRole("group", { name: en.upload.imagesTitle });
  await expect(photos.locator('img[src^="/api/images/"]')).toHaveCount(2);
  await expect.poll(() => loaded(photos)).toBe(true);
});
