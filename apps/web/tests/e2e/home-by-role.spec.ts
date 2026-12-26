import { expect, test, type Page } from "@playwright/test";
import { createJob, createUser, insert, placeIn } from "./db";
import { demo, en, logIn } from "./helpers";

const main = (page: Page) => page.getByRole("main");
const heading = (page: Page, name: string) => main(page).getByRole("heading", { name, exact: true });

/** A work profile, changed later than all others: it is the first in the list */
async function createWorker(visible: boolean) {
  const [seeker, place] = await Promise.all([createUser("SEEKER"), placeIn("qax", "İlisu")]);
  await insert("WorkerProfile", { userId: seeker.id, primaryProfession: "waiter", locationId: place.id, district: "qax", workTypes: "{PART_TIME}", expectedPayPeriod: "HOUR", visible, updatedAt: new Date() });
  return seeker;
}

test("an employer's home shows workers, new applications and their own jobs, not vacancies", async ({ page }) => {
  const [employer, shown, hidden] = await Promise.all([createUser("EMPLOYER"), createWorker(true), createWorker(false)]);
  const job = await createJob(employer);
  const applicationId = await insert("Application", { jobId: job.id, userId: shown.id, updatedAt: new Date() });
  await insert("Notification", { userId: employer.id, type: "NEW_APPLICATION", applicationId, sendKey: `NEW_APPLICATION:${applicationId}` });
  await logIn(page, employer.email, employer.password);

  await expect(heading(page, en.home.titleEmployer)).toBeVisible();
  await expect(heading(page, en.home.title)).toHaveCount(0);
  await expect(heading(page, en.home.latest)).toHaveCount(0);
  await expect(main(page).getByRole("link", { name: shown.name })).toBeVisible();
  await expect(main(page).getByText(hidden.name)).toHaveCount(0);
  await expect(main(page).getByRole("listitem").filter({ hasText: job.title })).toContainText(en.applications.count.replace("{count}", "1"));
  // Looking at the home page does not count as having seen the application
  const news = main(page).getByRole("link", { name: `${en.applications.titleEmployer} ${en.applications.newCount.replace("{count}", "1")}` });
  await page.reload();
  await expect(news).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await main(page).getByRole("searchbox", { name: en.workers.searchPlaceholder }).fill(shown.name);
  await main(page).getByRole("button", { name: en.home.search }).click();
  await expect(page).toHaveURL(/\/en\/workers\?/);
  await expect(main(page).getByRole("link", { name: shown.name })).toBeVisible();
});

test("a new employer is told that they have no jobs yet", async ({ page }) => {
  const employer = await createUser("EMPLOYER");
  await logIn(page, employer.email, employer.password);
  await expect(main(page).getByText(en.myJobs.empty)).toBeVisible();
  await expect(main(page).getByRole("link", { name: en.nav.postJob })).toHaveAttribute("href", "/en/jobs/new");
  await expect(main(page).getByRole("link", { name: en.applications.titleEmployer })).toHaveCount(0);
});

test("job seekers and visitors see vacancies on the home page", async ({ page }) => {
  await page.goto("/en");
  for (const who of ["visitor", "seeker"]) {
    if (who === "seeker") await logIn(page, demo.seeker);
    await expect(heading(page, en.home.title), who).toBeVisible();
    await expect(heading(page, en.home.latest), who).toBeVisible();
    await expect(heading(page, en.home.titleEmployer), who).toHaveCount(0);
  }
});

test("a job seeker whom employers cannot find is reminded of their profile", async ({ page }) => {
  const [missing, hidden, shown] = await Promise.all([createUser("SEEKER"), createWorker(false), createWorker(true)]);
  const { profileMissing, profileFill, profileHidden, profileOpen } = en.home;
  for (const [who, text, action] of [[missing, profileMissing, profileFill], [hidden, profileHidden, profileOpen]] as const) {
    await page.context().clearCookies();
    await logIn(page, who.email, who.password);
    await expect(main(page).getByText(text)).toBeVisible();
    await expect(main(page).getByRole("link", { name: action })).toHaveAttribute("href", "/en/my/profile");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  await page.context().clearCookies();
  await logIn(page, shown.email, shown.password);
  await expect(heading(page, en.home.latest)).toBeVisible();
  await expect(heading(page, en.home.profileTitle)).toHaveCount(0);
});

test("a visitor sees a new one-day job for a later day on the home page", async ({ page }) => {
  const employer = await createUser("EMPLOYER");
  const workStart = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
  const job = await createJob(employer, { employmentType: "ONE_DAY", workStart, durationHours: 3, payPeriod: "JOB", expiresAt: workStart, createdAt: new Date() });
  await page.goto("/en");
  const latest = main(page).locator("section").filter({ has: page.getByRole("heading", { name: en.home.latest, exact: true }) });
  await expect(latest.getByRole("link", { name: job.title })).toBeVisible();
});

test("a visitor says what they look for and gets that home page", async ({ page }) => {
  const employer = await createUser("EMPLOYER");
  await page.goto("/en");
  const choice = main(page).getByRole("group", { name: en.home.choiceLabel });
  const seeker = choice.getByRole("button", { name: en.auth.roleSeeker });
  const hiring = choice.getByRole("button", { name: en.auth.roleEmployer });
  const tabs = page.getByRole("navigation", { name: en.nav.tabs });
  const phone = await tabs.isVisible();
  // The jobs are there without an answer
  await expect(heading(page, en.home.latest)).toBeVisible();
  await expect(seeker).not.toHaveAttribute("aria-pressed");

  await hiring.focus();
  await page.keyboard.press("Enter");
  await expect(heading(page, en.home.titleEmployer)).toBeVisible();
  await expect(heading(page, en.home.latest)).toHaveCount(0);
  await expect(heading(page, en.myJobs.title)).toHaveCount(0);
  await expect(hiring).toHaveAttribute("aria-pressed", "true");
  // The pressed button is gone; the keyboard stays in the page's content
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest("main"))).toBe(true);
  if (phone) await expect(tabs.getByRole("link")).toHaveText([en.nav.tabDiscover, en.nav.tabPost, en.nav.tabProfile]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // Kept, also for the registration
  await page.reload();
  await expect(heading(page, en.home.titleEmployer)).toBeVisible();
  await page.goto("/en/register");
  await expect(main(page).getByRole("radio", { name: en.auth.roleEmployer })).toBeChecked();
  await page.goto("/en/register?next=/en/jobs");
  await expect(main(page).getByRole("radio", { name: en.auth.roleSeeker })).toBeChecked();

  await page.goto("/en");
  await seeker.click();
  await expect(heading(page, en.home.latest)).toBeVisible();
  await expect(seeker).toHaveAttribute("aria-pressed", "true");
  await expect(seeker).toBeFocused();

  // An account's role wins
  await logIn(page, employer.email, employer.password);
  await expect(heading(page, en.home.titleEmployer)).toBeVisible();
  await expect(choice).toHaveCount(0);
});
