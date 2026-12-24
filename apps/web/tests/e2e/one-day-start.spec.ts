import { expect, test } from "@playwright/test";
import { createJob, createUser, insert } from "./db";
import { en, jobLink, logIn, otherPerson } from "./helpers";

const past = () => new Date(Date.now() - 60_000);
const oneDay = (workStart: Date) => ({ employmentType: "ONE_DAY", workStart, expiresAt: workStart, durationHours: 5, workersNeeded: 1 });

test("the page of a one-day job that has started says so and takes no applications", async ({ page, browser }) => {
  const [employer, seeker, applicant] = [await createUser("EMPLOYER"), await createUser("SEEKER"), await createUser("SEEKER")];
  const job = await createJob(employer, { ...oneDay(past()), contactPhone: "+994501234567" });
  await insert("Application", { jobId: job.id, userId: applicant.id, status: "ACCEPTED", updatedAt: new Date() });

  const main = page.getByRole("main");
  const expectNoWayIn = async () => {
    await expect(main.getByRole("heading", { level: 1, name: job.title })).toBeVisible();
    await expect(main.getByText(en.apply.errors.jobStarted)).toBeVisible();
    await expect(main.getByRole("button", { name: en.apply.submit, exact: true })).toHaveCount(0);
    await expect(main.getByRole("link", { name: en.auth.loginToApply })).toHaveCount(0);
    await expect(main.locator('[href^="tel:"]')).toHaveCount(0);
  };
  await page.goto(`/en/jobs/${job.id}`);
  await expectNoWayIn();
  await logIn(page, seeker.email, seeker.password);
  await page.goto(`/en/jobs/${job.id}`);
  await expectNoWayIn();
  await page.goto(`/en/jobs?q=${encodeURIComponent(job.title)}`);
  await expect(page.getByText(en.home.noResults)).toBeVisible();
  await expect(jobLink(page, job.title)).toHaveCount(0);

  const hired = await otherPerson(browser, page);
  await logIn(hired, applicant.email, applicant.password);
  await hired.goto(`/en/jobs/${job.id}`);
  await expect(hired.getByText(en.apply.errors.jobStarted)).toBeVisible();
  await expect(hired.getByText(en.apply.already)).toBeVisible();
  await hired.context().close();
});

test("someone who had the page open is told when they apply too late", async ({ page }) => {
  const [employer, seeker] = [await createUser("EMPLOYER"), await createUser("SEEKER")];
  const start = new Date(Date.now() + 15_000);
  const job = await createJob(employer, oneDay(start));
  await logIn(page, seeker.email, seeker.password);
  await page.goto(`/en/jobs/${job.id}`);
  const apply = page.getByRole("button", { name: en.apply.submit, exact: true });
  await expect(apply).toBeVisible();
  await page.waitForTimeout(Math.max(0, start.getTime() - Date.now() + 500));
  await apply.click();
  await expect(page.getByRole("main").getByText(en.apply.errors.jobStarted).first()).toBeVisible();
});

test("the employer gives a started job a new date, and has no end date to choose", async ({ page }) => {
  const employer = await createUser("EMPLOYER");
  const job = await createJob(employer, oneDay(past()));
  const closed = await createJob(employer, { ...oneDay(past()), status: "CLOSED" });
  await logIn(page, employer.email, employer.password);
  await page.goto("/en/my/jobs");
  const item = (title: string) => page.getByRole("main").getByRole("listitem").filter({ hasText: title });
  await expect(item(closed.title)).toContainText(en.manageJob.reopenStarted);
  await expect(item(closed.title).getByRole("button", { name: en.manageJob.reopen })).toHaveCount(0);

  const own = item(job.title);
  await expect(own).toContainText(en.myJobs.status.ARCHIVED);
  await own.locator("summary").filter({ hasText: en.myJobs.reactivate }).click();
  await expect(own.getByText(en.postJob.oneDayNote)).toBeVisible();
  await expect(own.locator("[type=date]")).toHaveCount(1);
  await own.locator("[type=date]").fill(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku" }).format(Date.now() + 2 * 24 * 60 * 60 * 1000));
  await own.locator("[type=time]").fill("10:00");
  await own.getByRole("button", { name: en.myJobs.reactivateSubmit }).click();
  await expect(own).toContainText(en.myJobs.status.ACTIVE);

  await page.goto("/en/jobs/new");
  await expect(page.getByRole("main").getByText(en.postJob.oneDayNote)).toBeVisible();
  await expect(page.locator('[name="endDate"]')).toHaveCount(0);
});
