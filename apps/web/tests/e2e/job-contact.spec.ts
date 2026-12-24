import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { forgetPostedJobs } from "./db";
import { demo, en, jobLink, logIn, newPerson, otherPerson, randomLetters, register, searchFor, untilItWorks } from "./helpers";

test.beforeEach(forgetPostedJobs);

// How applicants reach the employer: by phone, on WhatsApp, or only by applying on the site

const { contactMethods } = en.postJob;
type Method = keyof typeof contactMethods;

const contactChoice = (form: Locator, method: Method) =>
  form.getByRole("group", { name: en.postJob.contactMethod }).getByRole("radio", { name: contactMethods[method] });
const contactPhone = (form: Locator) => form.getByRole("textbox", { name: en.postJob.contactPhone });
/** The typed number and the restaurant's own, however they are written */
const NUMBERS = /50[\s-]*123[\s-]*45[\s-]*67|50[\s-]*000[\s-]*00[\s-]*02/;

/** The form of a new part-time job of the restaurant, filled in up to the contact. */
async function fillJob(page: Page, title: string) {
  await logIn(page, demo.restaurant);
  await page.goto("/en/jobs/new");
  const form = page.getByRole("main");
  await untilItWorks(
    () => form.getByRole("combobox", { name: en.postJob.chooseDistrict }).selectOption({ label: en.districts.qax }),
    () => expect(form.getByRole("combobox", { name: en.postJob.chooseVillage }).getByRole("option", { name: "İlisu" })).toBeAttached({ timeout: 2000 }),
  );
  await form.getByRole("combobox", { name: en.postJob.chooseVillage }).selectOption({ label: "İlisu" });
  await form.getByRole("radio", { name: en.jobType.PART_TIME }).check({ force: true });
  await form.getByRole("textbox", { name: en.postJob.titleLabel }).fill(title);
  await form.getByRole("radio", { name: en.categories.other }).check({ force: true });
  await form.getByRole("textbox", { name: en.postJob.description }).fill("Help in the kitchen three evenings a week.");
  return form;
}

async function send(page: Page) {
  await page.getByRole("main").getByRole("button", { name: en.postJob.submit }).click();
  await expect(page.getByRole("status").filter({ hasText: en.myJobs.created })).toBeVisible();
}

/** An admin sees the choice and approves the job; then a visitor opens it. */
async function openAsVisitor(browser: Browser, page: Page, title: string, method: Method) {
  const admin = await otherPerson(browser, page);
  await logIn(admin, demo.admin);
  await admin.goto("/en/admin/jobs");
  const waiting = admin.getByRole("main").getByRole("listitem").filter({ hasText: title });
  await expect(waiting).toContainText(`${en.admin.contactOnJob}: ${contactMethods[method]}`);
  // The owner has no phone of their own, so a job without a number shows their email
  await expect(waiting).toContainText(method === "SITE_ONLY" ? demo.restaurant : "+994501234567");
  await waiting.getByRole("button", { name: en.admin.approve, exact: true }).click();
  await expect(waiting).toBeHidden();
  await admin.context().close();

  const visitor = await otherPerson(browser, page);
  await searchFor(visitor, title);
  await jobLink(visitor, title).click();
  await expect(visitor.getByRole("heading", { level: 1, name: title })).toBeVisible();
  return visitor;
}

const phoneLinks = (page: Page) => page.locator('a[href^="tel:"]');
const chatLinks = (page: Page) => page.locator('a[href*="wa.me"]');

test("a phone is the first choice, and visitors can call it", async ({ page, browser }) => {
  const title = `Phone helper ${randomLetters()}`;
  const form = await fillJob(page, title);
  await expect(contactChoice(form, "PHONE")).toBeChecked();
  await contactPhone(form).fill("050 123 45 67");
  await send(page);

  const visitor = await openAsVisitor(browser, page, title, "PHONE");
  await expect(visitor.getByRole("link", { name: "+994501234567" })).toHaveAttribute("href", "tel:+994501234567");
  await expect(chatLinks(visitor)).toHaveCount(0);
  await visitor.context().close();
});

test("WhatsApp needs a number, and visitors get a button that opens the chat", async ({ page, browser }) => {
  const title = `Chat helper ${randomLetters()}`;
  const form = await fillJob(page, title);
  await contactChoice(form, "WHATSAPP").check({ force: true });
  await contactPhone(form).fill("");
  await form.getByRole("button", { name: en.postJob.submit }).click();
  await expect(contactPhone(form)).toBeFocused();
  await contactPhone(form).fill("050 123 45 67");
  await send(page);

  const visitor = await openAsVisitor(browser, page, title, "WHATSAPP");
  const chat = visitor.getByRole("link", { name: "WhatsApp: +994501234567" });
  await expect(chat).toHaveAttribute("href", "https://wa.me/994501234567");
  await expect(chat).toHaveAttribute("target", "_blank");
  await expect(chat).toHaveAttribute("rel", /noopener/);
  expect((await chat.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(phoneLinks(visitor)).toHaveCount(0);
  await visitor.context().close();
});

test("with applications only, no number reaches the visitor, and a job seeker can apply", async ({ page, browser }) => {
  const title = `Quiet helper ${randomLetters()}`;
  const form = await fillJob(page, title);
  // A number typed before the choice is changed, here with the keyboard, is not saved
  await contactPhone(form).fill("050 123 45 67");
  await contactChoice(form, "PHONE").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(contactChoice(form, "SITE_ONLY")).toBeChecked();
  await expect(contactPhone(form)).toBeHidden();
  await send(page);

  const visitor = await openAsVisitor(browser, page, title, "SITE_ONLY");
  await expect(phoneLinks(visitor)).toHaveCount(0);
  await expect(chatLinks(visitor)).toHaveCount(0);
  await expect(visitor.getByRole("link", { name: en.auth.loginToApply }).filter({ visible: true })).toBeVisible();
  // The whole answers: the page with its metadata and data for the scripts, the same for a click on a link, and the API
  const address = visitor.url();
  const id = new URL(address).pathname.split("/").at(-1)!;
  for (const [url, headers] of [[address, {}], [address, { RSC: "1" }], [`/api/v1/jobs/${id}`, {}]] as const) {
    const answer = await visitor.request.get(url, { headers });
    expect(answer.ok()).toBe(true);
    const text = await answer.text();
    expect(text).toContain(title);
    expect(text).not.toMatch(NUMBERS);
  }

  await register(visitor, newPerson());
  await visitor.goto(address);
  await visitor.getByRole("button", { name: en.apply.submit, exact: true }).click();
  await expect(visitor.getByText(en.apply.already)).toBeVisible();
  await visitor.context().close();

  // Editing and copying keep the choice
  await page.goto("/en/my/jobs");
  const own = page.getByRole("main").getByRole("listitem").filter({ hasText: title });
  for (const name of [en.manageJob.edit, en.manageJob.duplicate]) {
    await page.goto((await own.getByRole("link", { name }).getAttribute("href"))!);
    await expect(contactChoice(form, "SITE_ONLY")).toBeChecked();
    await expect(contactPhone(form)).toBeHidden();
    await page.goto("/en/my/jobs");
  }
});

test("the choice works before the page's scripts arrive", async ({ page }) => {
  const title = `Early helper ${randomLetters()}`;
  await logIn(page, demo.restaurant);
  // A copy, so that every other field is filled in
  await page.goto("/en/my/jobs");
  const copy = await page.getByRole("main").getByRole("listitem").filter({ hasText: "İngilis dili müəllimi" }).first().getByRole("link", { name: en.manageJob.duplicate }).getAttribute("href");
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await arrived;
    await route.continue();
  });
  await page.goto(copy!, { waitUntil: "commit" });
  const form = page.getByRole("main");
  await form.getByRole("textbox", { name: en.postJob.titleLabel }).fill(title);
  await contactPhone(form).fill("not a number");
  await contactChoice(form, "SITE_ONLY").check({ force: true });
  await expect(contactPhone(form)).toBeHidden();
  await form.getByRole("button", { name: en.postJob.submit }).click();
  arrive();
  await expect(page.getByRole("status").filter({ hasText: en.myJobs.created })).toBeVisible();
  await page.getByRole("main").getByRole("listitem").filter({ hasText: title }).getByRole("link", { name: en.manageJob.edit }).click();
  await expect(contactChoice(form, "SITE_ONLY")).toBeChecked();
});
