import { expect, test, type Page } from "@playwright/test";
import { createJob, createUser, insert, unreadNotifications as unread } from "./db";
import { en, logIn, openAccountMenu } from "./helpers";

type User = Awaited<ReturnType<typeof createUser>>;
const n = en.notifications;
const said = (count: number) => `${n.title}, ${n.unread.replace("{count}", String(count))}`;
const bell = (page: Page) => page.getByRole("banner").getByRole("link", { name: n.title });
const main = (page: Page) => page.getByRole("main");

async function sendOffer(employer: User, seeker: User) {
  const offerId = await insert("JobOffer", { employerId: employer.id, workerId: seeker.id, message: "Can you help on Sunday?" });
  await insert("Notification", { type: "NEW_OFFER", sendKey: `NEW_OFFER:${offerId}`, userId: seeker.id, offerId });
}

test("an offer that comes while the site is open gets its number without a reload", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  await page.clock.install();
  await logIn(page, seeker.email, seeker.password);
  await expect(bell(page)).toHaveAccessibleName(n.title);
  // Not lost by the new number: a refresh is not a reload
  await main(page).getByRole("searchbox").first().fill("half a word");
  await sendOffer(employer, seeker);
  await page.clock.fastForward(61_000);
  await expect(bell(page)).toHaveAccessibleName(said(1));
  await expect(main(page).getByRole("searchbox").first()).toHaveValue("half a word");
  const menu = await openAccountMenu(page, seeker.name);
  await expect(menu.getByRole("link", { name: en.nav.offersReceived }).filter({ visible: true })).toHaveText(`${en.nav.offersReceived}1`);
});

test("the bell leads to the list, and a line of it to the offer, which is then no longer new", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  await sendOffer(employer, seeker);
  await logIn(page, seeker.email, seeker.password);
  await expect(bell(page)).toHaveAccessibleName(said(1));
  await bell(page).click();
  await expect(page.getByRole("heading", { level: 1, name: n.title })).toBeVisible();
  const line = main(page).getByRole("listitem").getByRole("link");
  await expect(line).toContainText(en.offers.new);
  // Looking at the list is not enough
  await page.reload();
  expect(await unread(seeker)).toBe(1);

  await line.click();
  await expect(main(page).getByText("Can you help on Sunday?")).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName(n.title);
  expect(await unread(seeker)).toBe(0);
});

test("everything can be marked as read at once, also in the menu", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const job = await createJob(employer);
  const applicationId = await insert("Application", { jobId: job.id, userId: seeker.id, status: "ACCEPTED", updatedAt: new Date() });
  await insert("Notification", { type: "APPLICATION_STATUS", sendKey: `APPLICATION_STATUS:${applicationId}`, userId: seeker.id, applicationId });
  await sendOffer(employer, seeker);
  await logIn(page, seeker.email, seeker.password);
  await page.goto("/en/my/notifications");
  await expect(main(page).getByRole("listitem")).toHaveCount(2);
  await expect(main(page).getByRole("listitem").filter({ hasText: job.title })).toHaveCount(1);
  await main(page).getByRole("button", { name: n.readAll }).click();
  await expect(bell(page)).toHaveAccessibleName(n.title);
  await expect(main(page).getByRole("button", { name: n.readAll })).toHaveCount(0);
  const menu = await openAccountMenu(page, seeker.name);
  await expect(menu.getByRole("link", { name: en.nav.offersReceived }).filter({ visible: true })).toHaveText(en.nav.offersReceived);
});

test("an employer's bell counts applications, and there is no bell without an account", async ({ page }) => {
  await page.goto("/en");
  await expect(main(page).getByRole("heading").first()).toBeVisible();
  await expect(bell(page)).toHaveCount(0);
  await page.goto("/en/my/notifications");
  await expect(page).toHaveURL(/\/en\/login\?next=/);

  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const job = await createJob(employer);
  const applicationId = await insert("Application", { jobId: job.id, userId: seeker.id, updatedAt: new Date() });
  await insert("Notification", { type: "NEW_APPLICATION", sendKey: `NEW_APPLICATION:${applicationId}`, userId: employer.id, applicationId });
  await logIn(page, employer.email, employer.password);
  await bell(page).click();
  await main(page).getByRole("link", { name: n.events.NEW_APPLICATION.replace("{name}", seeker.name) }).click();
  await expect(page.getByRole("heading", { level: 1, name: seeker.name })).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName(n.title);
});

for (const width of [320, 360]) {
  test(`the header fits a ${width}px phone with the bell`, async ({ page }) => {
    const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
    await sendOffer(employer, seeker);
    await page.setViewportSize({ width, height: 700 });
    await logIn(page, seeker.email, seeker.password);
    await page.goto("/az/my/notifications");
    await expect(main(page).getByRole("listitem")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const right = await page.getByRole("banner").locator("summary").filter({ visible: true }).evaluate((menu) => menu.getBoundingClientRect().right);
    expect(right).toBeLessThanOrEqual(width - 12);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bell-${test.info().project.name}-${width}.png` });
  });
}
