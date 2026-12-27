import { expect, test } from "@playwright/test";
import { createJob, createUser, insert } from "./db";
import { en, logIn, otherPerson } from "./helpers";

test("an employer rejects an applicant, who sees it and cannot apply again, and may still change their mind", async ({ page, browser }) => {
  const a = en.applications;
  const [employer, seeker] = await Promise.all([createUser("EMPLOYER"), createUser("SEEKER")]);
  const job = await createJob(employer);
  await insert("Application", { jobId: job.id, userId: seeker.id, message: "I can start tomorrow", updatedAt: new Date() });

  await logIn(page, employer.email, employer.password);
  await page.goto("/en/my/applications");
  await page.getByRole("main").getByRole("link", { name: seeker.name }).click();
  const badge = (text: string) => page.getByRole("main").getByText(text, { exact: true }).filter({ visible: true });
  // On a phone the answer comes before the message and the CV. Rejecting takes a second step
  await expect(page.getByRole("button", { name: a.accept, exact: true })).toBeInViewport();
  const confirm = page.getByRole("button", { name: a.rejectConfirm });
  await expect(confirm).toBeHidden();
  await page.getByText(a.reject, { exact: true }).click();
  await confirm.dblclick();
  await expect(badge(a.status.REJECTED)).toBeVisible();
  await expect(page.getByText(a.rejected)).toBeVisible();

  const applicant = await otherPerson(browser, page);
  await logIn(applicant, seeker.email, seeker.password);
  await applicant.goto("/en/my/applications");
  const row = applicant.getByRole("main").getByRole("listitem").filter({ hasText: job.title });
  await expect(row).toContainText(a.seekerStatus.REJECTED);
  await expect(row).not.toContainText(a.hired);
  await expect(row.getByText(a.withdraw)).toHaveCount(0);
  await row.getByRole("link", { name: job.title }).click();
  await expect(applicant.getByText(en.apply.already)).toBeVisible();
  await expect(applicant.getByRole("button", { name: en.apply.submit, exact: true })).toHaveCount(0);

  await page.getByText(a.changeAnswer, { exact: true }).click();
  await page.getByRole("button", { name: a.accept, exact: true }).click();
  await expect(badge(a.status.ACCEPTED)).toBeVisible();
  await applicant.goto("/en/my/applications");
  await expect(row).toContainText(a.hired);
  await applicant.context().close();
});
