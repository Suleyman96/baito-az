import { expect, test, type Page } from "@playwright/test";
import { createJob, createUser, insert } from "./db";
import { en, logIn, openAccountMenu } from "./helpers";

const w = en.work;
const main = (page: Page) => page.getByRole("main");
const count = (text: string, n: number) => text.replace("{count}", String(n));
const HOUR = 60 * 60 * 1000;

test("both sides find what is ahead and what is over, and the employer completes it", async ({ page, browser }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const day = (hours: number) => {
    const workStart = new Date(Date.now() + hours * HOUR);
    return { employmentType: "ONE_DAY", publishedAt: null, workStart, expiresAt: workStart, durationHours: 2, contactPhone: "+994501234567" };
  };
  const [ahead, over] = [await createJob(employer, day(48)), await createJob(employer, day(-48))];
  for (const { id } of [ahead, over]) await insert("Application", { jobId: id, userId: seeker.id, status: "ACCEPTED", updatedAt: new Date(Date.now() - 72 * HOUR) });
  await insert("JobOffer", { employerId: employer.id, workerId: seeker.id, message: "Can you help on Sundays?", status: "ACCEPTED", respondedAt: new Date() });
  const item = (at: Page, { title }: { title: string }) => main(at).getByRole("listitem").filter({ has: at.getByRole("heading", { name: title }) });

  await logIn(page, seeker.email, seeker.password);
  await (await openAccountMenu(page, seeker.name)).getByRole("link", { name: w.seeker.title, exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: w.seeker.title })).toBeVisible();
  await expect(item(page, ahead).getByRole("link", { name: "+994501234567" })).toBeVisible();
  await expect(item(page, ahead)).toContainText(w.reviewsFrom.split("{date}")[0]);
  await expect(item(page, over)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: w.agreements })).toBeVisible();
  await main(page).getByRole("link", { name: count(w.seeker.past, 1) }).click();
  await expect(item(page, over)).toContainText(w.ended);
  // The worker need not wait for the employer to complete the job
  await item(page, over).getByRole("link", { name: en.applications.writeReview }).click();
  await expect(page).toHaveURL("/en/my/reviews");
  await expect(main(page).getByText(en.reviews.forJob.replace("{title}", over.title))).toBeVisible();
  await expect(main(page).getByRole("button", { name: en.reviews.submit })).toHaveCount(1);
  await page.goto("/en/my/work?view=past");
  await expect(item(page, ahead)).toHaveCount(0);

  const other = await (await browser.newContext({ viewport: page.viewportSize()! })).newPage();
  await logIn(other, employer.email, employer.password);
  await (await openAccountMenu(other, employer.name)).getByRole("link", { name: w.employer.title, exact: true }).filter({ visible: true }).click();
  await expect(item(other, ahead)).toContainText(seeker.name);
  await main(other).getByRole("link", { name: count(w.employer.past, 1) }).click();
  await expect(item(other, over)).toContainText(w.completeReminder);
  await item(other, over).locator("summary").click();
  await item(other, over).getByRole("button", { name: en.manageJob.completeConfirm }).click();
  await expect(item(other, over)).toContainText(en.applications.jobCompleted);
  await item(other, over).getByRole("link", { name: en.applications.writeReview }).click();
  await expect(other).toHaveURL("/en/my/reviews");
  await other.context().close();

  await page.reload();
  await expect(item(page, over).getByRole("link", { name: en.applications.writeReview })).toBeVisible();
});

test("without any work each side is shown the way to it", async ({ page }) => {
  const seeker = await createUser("SEEKER");
  await page.goto("/en/my/work");
  await expect(page).toHaveURL(/\/en\/login\?next=/);
  await logIn(page, seeker.email, seeker.password);
  await page.goto("/en/my/work");
  await expect(main(page)).toContainText(w.seeker.emptyCurrent);
  await expect(main(page).getByRole("link", { name: en.applications.browse })).toHaveAttribute("href", "/en/jobs");
  await page.goto("/en/my/work?view=past");
  await expect(main(page)).toContainText(w.seeker.emptyPast);
});
