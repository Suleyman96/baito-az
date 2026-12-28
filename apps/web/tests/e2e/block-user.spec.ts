import { expect, test, type Page } from "@playwright/test";
import { createJob, createUser, insert } from "./db";
import { accountDetails, demo, en, fillLogin, logIn, otherPerson } from "./helpers";

const main = (page: Page) => page.getByRole("main");

async function setBlocked(admin: Page, person: { name: string }, block: boolean) {
  await admin.goto(`/en/admin/users?q=${encodeURIComponent(person.name)}`);
  const row = main(admin).getByRole("listitem").filter({ hasText: person.name });
  const [ask, unblock] = [row.locator("summary").filter({ hasText: en.admin.block }), row.getByRole("button", { name: en.admin.unblock, exact: true })];
  if (block) {
    // Nothing happens before the second step
    const confirm = row.getByRole("button", { name: en.admin.blockConfirm });
    await expect(confirm).toBeHidden();
    await ask.click();
    await expect(row.getByText(en.admin.blockNote)).toBeVisible();
    await expect(row.getByText(en.admin.blockedBadge, { exact: true })).toHaveCount(0);
    await confirm.click();
  } else await unblock.click();
  await expect(block ? unblock : ask).toBeVisible();
  await expect(row.getByText(en.admin.blockedBadge, { exact: true })).toHaveCount(block ? 1 : 0);
}

test("a blocked employer is out with a reason and their job is gone, until an admin unblocks them", async ({ page, browser }) => {
  const [employer, seeker] = await Promise.all([createUser("EMPLOYER"), createUser("SEEKER")]);
  const [applied, open] = [await createJob(employer), await createJob(employer)];
  await insert("Application", { jobId: applied.id, userId: seeker.id, updatedAt: new Date() });
  const [boss, worker] = [await otherPerson(browser, page), await otherPerson(browser, page)];
  await logIn(boss, employer.email, employer.password);
  await logIn(worker, seeker.email, seeker.password);
  await worker.goto(`/en/jobs/${open.id}`);

  await logIn(page, demo.admin);
  await setBlocked(page, employer, true);
  await boss.goto("/en/my/jobs");
  await expect(boss).toHaveURL(/\/en\/login\?next=/);
  await fillLogin(boss, employer.email, employer.password);
  await expect(main(boss).getByRole("alert")).toHaveText(en.auth.errors.blocked);

  // The job seeker still had the job open
  await main(worker).getByRole("button", { name: en.apply.submit, exact: true }).click();
  await expect(main(worker).getByRole("alert")).toHaveText(en.apply.errors.jobUnavailable);
  await worker.goto(`/en/jobs/${applied.id}`);
  await expect(main(worker).getByText(en.job.notFound)).toBeVisible();

  await setBlocked(page, employer, false);
  await fillLogin(boss, employer.email, employer.password);
  await expect(boss).toHaveURL("/en/my/jobs");
  await expect(main(boss).getByRole("link", { name: open.title })).toBeVisible();
  await worker.goto(`/en/jobs/${applied.id}`);
  await expect(worker.getByRole("heading", { level: 1, name: applied.title })).toBeVisible();
  await Promise.all([boss.context().close(), worker.context().close()]);
});

test("a job seeker who is blocked while filling in a form saves nothing", async ({ page, browser }) => {
  const seeker = await createUser("SEEKER");
  const person = await otherPerson(browser, page);
  await logIn(person, seeker.email, seeker.password);
  await person.goto("/en/account");
  const name = main(person).getByRole("textbox", { name: en.auth.name });
  await name.fill(`${seeker.name} Changed`);

  await logIn(page, demo.admin);
  await setBlocked(page, seeker, true);
  await accountDetails(person).getByRole("button", { name: en.account.save, exact: true }).click();
  await expect(person).toHaveURL(/\/en\/login/);
  await page.reload();
  await expect(main(page).getByRole("listitem").filter({ hasText: seeker.name })).not.toContainText("Changed");
  await person.context().close();
});

test("an application to a job whose page is gone says so and does not lead there", async ({ page }) => {
  const [blocked, employer, seeker] = await Promise.all([createUser("EMPLOYER", { blockedAt: new Date() }), createUser("EMPLOYER"), createUser("SEEKER")]);
  const [hidden, ended, listed] = [await createJob(blocked), await createJob(employer, { expiresAt: new Date(Date.now() - 60_000) }), await createJob(employer)];
  for (const job of [hidden, ended, listed]) await insert("Application", { jobId: job.id, userId: seeker.id, updatedAt: new Date() });
  await logIn(page, seeker.email, seeker.password);
  await page.goto("/en/my/applications");
  await expect(main(page).getByRole("link", { name: listed.title })).toBeVisible();
  for (const job of [hidden, ended]) {
    await expect(main(page).getByRole("listitem").filter({ hasText: job.title })).toContainText(en.applications.jobClosed);
    await expect(main(page).getByRole("link", { name: job.title })).toHaveCount(0);
  }
});

test("an employer is not led to the profile of a blocked applicant, which is gone", async ({ page }) => {
  const [employer, active, blocked] = await Promise.all([createUser("EMPLOYER"), createUser("SEEKER"), createUser("SEEKER", { blockedAt: new Date() })]);
  const job = await createJob(employer);
  await logIn(page, employer.email, employer.password);
  for (const [seeker, links] of [[active, 1], [blocked, 0]] as const) {
    const id = await insert("Application", { jobId: job.id, userId: seeker.id, updatedAt: new Date() });
    await page.goto(`/en/my/applications/${id}`);
    await expect(main(page).getByRole("heading", { level: 1, name: seeker.name })).toBeVisible();
    await expect(main(page).getByRole("link", { name: en.applications.viewProfile })).toHaveCount(links);
  }
});
