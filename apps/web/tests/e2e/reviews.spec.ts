import { expect, test, type Page } from "@playwright/test";
import { createJob, createUser, insert } from "./db";
import { en, logIn, openAccountMenu, otherPerson } from "./helpers";

test("the chosen stars stay when the server refuses the review, and are sent with the next one", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const now = new Date();
  const job = await createJob(employer, { status: "COMPLETED", completedAt: now });
  await insert("Application", { jobId: job.id, userId: seeker.id, status: "ACCEPTED", updatedAt: now });
  await logIn(page, seeker.email, seeker.password);
  // The menu says that there is something to write
  await expect((await openAccountMenu(page, seeker.name)).getByRole("link", { name: `${en.nav.reviews} , ${en.reviews.toWrite.replace("{count}", "1")}` }).filter({ visible: true })).toBeVisible();
  await page.goto("/en/my/reviews");

  const main = page.getByRole("main");
  const stars = main.getByRole("radio", { name: en.reviews.star.replace("{count}", "4") });
  const comment = main.getByRole("textbox", { name: en.reviews.commentLabel });
  const send = main.getByRole("button", { name: en.reviews.submit });
  await stars.check({ force: true });
  // Long enough for the browser's own check, but only spaces for the server's
  await comment.fill("      ");
  await send.click();
  await expect(main.getByRole("alert")).toHaveText(en.reviews.errors.commentShort);
  await expect(stars).toBeChecked();

  await comment.fill("Paid on time, a friendly team");
  await send.click();
  await expect(main.getByText("Paid on time, a friendly team")).toBeVisible();
  await expect(main.getByText(en.reviews.pendingEmpty)).toBeVisible();
});

test("once the job is completed both sides review each other, once, and everyone sees it", async ({ page, browser }) => {
  const r = en.reviews;
  const [employer, seeker] = await Promise.all([createUser("EMPLOYER"), createUser("SEEKER")]);
  const job = await createJob(employer);
  await insert("Application", { jobId: job.id, userId: seeker.id, status: "ACCEPTED", updatedAt: new Date() });
  const write = async (tab: Page, stars: number, text: string) => {
    await tab.getByRole("radio", { name: r.star.replace("{count}", String(stars)) }).check({ force: true });
    await tab.getByRole("textbox", { name: r.commentLabel }).fill(text);
    await tab.getByRole("button", { name: r.submit }).dblclick();
  };

  await logIn(page, employer.email, employer.password);
  await page.goto("/en/my/jobs");
  await page.getByRole("main").locator("summary").filter({ hasText: en.manageJob.complete }).click();
  await page.getByRole("button", { name: en.manageJob.completeConfirm }).click();
  await page.getByRole("main").getByRole("link", { name: en.applications.writeReview }).click();
  await expect(page).toHaveURL("/en/my/reviews");
  await page.getByRole("button", { name: r.submit }).click();
  await expect(page.getByText(r.errors.ratingInvalid)).toBeVisible();
  const secondTab = await page.context().newPage();
  await secondTab.goto("/en/my/reviews");
  await write(page, 5, "Punctual and careful");
  await expect(page.getByRole("main").getByText("Punctual and careful")).toHaveCount(1);
  await expect(page.getByText(r.pendingEmpty)).toBeVisible();
  await write(secondTab, 1, "A second opinion");
  await expect(secondTab.getByRole("main").getByRole("alert")).toHaveText(r.errors.alreadyReviewed);
  await expect(secondTab.getByRole("button", { name: r.submit })).toHaveCount(0);
  await page.goto("/en/my/jobs");
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: job.title })).toContainText(en.myJobs.status.COMPLETED);
  await expect(page.getByRole("main").getByRole("link", { name: en.applications.writeReview })).toHaveCount(0);

  const worker = await otherPerson(browser, page);
  await logIn(worker, seeker.email, seeker.password);
  await worker.goto("/en/my/applications");
  await worker.getByRole("main").getByRole("link", { name: en.applications.writeReview }).click();
  await expect(worker.getByText("Punctual and careful")).toBeVisible();
  await write(worker, 2, "Paid a week late");
  await expect(worker.getByText(r.pendingEmpty)).toBeVisible();
  await worker.goto("/en/my/applications");
  await expect(worker.getByRole("main").getByRole("listitem").filter({ hasText: job.title })).toContainText(en.applications.seekerStatus.ACCEPTED);
  await expect(worker.getByRole("main").getByRole("link", { name: en.applications.writeReview })).toHaveCount(0);

  const visitor = await otherPerson(browser, page);
  for (const [address, stars, text] of [[`/en/workers/${seeker.id}`, "5 / 5", "Punctual and careful"], [`/en/companies/${employer.companyId}`, "2 / 5", "Paid a week late"]]) {
    await visitor.goto(address);
    const review = visitor.getByRole("main").getByRole("listitem").filter({ hasText: text });
    await expect(review.getByRole("img", { name: stars })).toBeVisible();
    await expect(visitor.getByText("A second opinion")).toHaveCount(0);
  }
  await Promise.all([worker.context().close(), visitor.context().close()]);
});
