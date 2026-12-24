import { expect, test } from "@playwright/test";
import { createJob, createUser } from "./db";
import { demo, en, logIn, otherPerson } from "./helpers";

test("an admin takes down an archived job, and its employer can only send it for review", async ({ page, browser }) => {
  const employer = await createUser("EMPLOYER");
  const job = await createJob(employer, { status: "ARCHIVED", archivedAt: new Date() });
  const owner = await otherPerson(browser, page);
  await logIn(owner, employer.email, employer.password);
  await owner.goto("/en/my/jobs");
  const own = owner.getByRole("main").getByRole("listitem").filter({ hasText: job.title });
  await expect(own.getByText(en.myJobs.reactivate, { exact: true })).toBeVisible();

  await logIn(page, demo.admin);
  const main = page.getByRole("main");
  await page.goto(`/en/admin/jobs?tab=ARCHIVED&q=${encodeURIComponent(job.title)}`);
  const row = main.getByRole("listitem").filter({ has: page.getByText(job.title) });
  await row.getByRole("button", { name: en.admin.close, exact: true }).click();
  await expect(row).toHaveCount(0);
  await page.goto(`/en/admin/jobs?tab=CLOSED&q=${encodeURIComponent(job.title)}`);
  await expect(main.getByText(job.title)).toBeVisible();
  await expect(main.getByRole("button", { name: en.admin.close, exact: true })).toHaveCount(0);

  await owner.reload();
  await expect(own).toContainText(en.myJobs.status.CLOSED);
  await expect(own.getByText(en.myJobs.reactivate, { exact: true })).toHaveCount(0);
  await own.getByRole("button", { name: en.manageJob.reopen }).click();
  await expect(own).toContainText(en.myJobs.status.PENDING);
  await owner.context().close();
});
