import { expect, test, type Page } from "@playwright/test";
import { createJob, createUser } from "./db";
import { demo, en, fillLogin, jobLink, logIn, newPerson, otherPerson, randomLetters, register, searchFor } from "./helpers";

const JOB = "Kassir (axşam növbəsi)";
const r = en.report;
const reportButton = (page: Page, subject: string) => page.getByRole("main").getByRole("button", { name: `${r.button}: ${subject}`, exact: true });

async function openJob(page: Page) {
  await searchFor(page, JOB);
  await jobLink(page, JOB).click();
  await expect(page.getByRole("heading", { level: 1, name: JOB })).toBeVisible();
}

test("a visitor logs in, comes back and reports a job, which only the admin sees", async ({ page, browser }) => {
  const person = newPerson();
  await register(page, person);
  const visitor = await otherPerson(browser, page);
  await openJob(visitor);
  const address = visitor.url();
  await visitor.getByRole("main").getByRole("link", { name: `${r.button}: ${JOB}` }).click();
  await expect(visitor).toHaveURL(/\/en\/login\?next=/);
  await fillLogin(visitor, person.email, person.password);
  await expect(visitor).toHaveURL(address);

  await reportButton(visitor, JOB).click();
  const dialog = visitor.getByRole("dialog", { name: r.titles.JOB });
  await expect(dialog.getByText(r.note)).toBeVisible();
  await dialog.getByRole("button", { name: r.submit }).click();
  await expect(dialog.getByText(r.errors.reasonRequired)).toBeVisible();
  await dialog.getByRole("radio", { name: r.reasons.MISLEADING }).check();
  const details = `The pay is different ${randomLetters()}`;
  await dialog.getByRole("textbox", { name: r.details }).fill(details);
  await dialog.getByRole("button", { name: r.submit }).click();
  await expect(dialog.getByRole("status")).toHaveText(r.sent);
  await dialog.getByRole("button", { name: en.offers.close }).last().click();
  await expect(dialog).toBeHidden();

  const admin = await otherPerson(browser, page);
  await logIn(admin, demo.admin);
  await admin.goto("/en/admin/reports");
  await expect(admin.getByRole("main").getByRole("listitem").filter({ hasText: details })).toContainText(JOB);
  await visitor.context().close();
  await admin.context().close();
});

test("a failed report keeps what was typed", async ({ page }) => {
  await register(page, newPerson());
  await openJob(page);
  await reportButton(page, JOB).click();
  const dialog = page.getByRole("dialog", { name: r.titles.JOB });
  await dialog.getByRole("radio", { name: r.reasons.OTHER }).check();
  await dialog.getByRole("textbox", { name: r.details }).fill("Something is wrong here");
  await page.route("**/en/jobs/**", (route) => (route.request().method() === "POST" ? route.abort() : route.fallback()));
  await dialog.getByRole("button", { name: r.submit }).click();
  await expect(dialog.getByRole("alert")).toHaveText(r.errors.failed);
  await expect(dialog.getByRole("textbox", { name: r.details })).toHaveValue("Something is wrong here");
  await expect(dialog.getByRole("radio", { name: r.reasons.OTHER })).toBeChecked();
});

test("a company can be reported, but not one's own company or job", async ({ page, browser }) => {
  await logIn(page, demo.market);
  await openJob(page);
  await expect(page.getByRole("link", { name: "Bərəkət Market" })).toBeVisible();
  await expect(page.getByRole("button", { name: r.button })).toHaveCount(0);
  await page.getByRole("link", { name: "Bərəkət Market" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Bərəkət Market" })).toBeVisible();
  await expect(page.getByRole("button", { name: `${r.button}: Bərəkət Market` })).toHaveCount(0);
  const address = page.url();

  const other = await otherPerson(browser, page);
  await register(other, newPerson());
  await other.goto(address);
  await reportButton(other, "Bərəkət Market").click();
  const dialog = other.getByRole("dialog", { name: r.titles.USER });
  await dialog.getByRole("radio", { name: r.reasons.SPAM }).check();
  await dialog.getByRole("button", { name: r.submit }).click();
  await expect(dialog.getByRole("status")).toHaveText(r.sent);
  await other.context().close();
});

test("an admin handles a report once, and reporting the same job again brings no second one", async ({ page, browser }) => {
  const [employer, seeker] = await Promise.all([createUser("EMPLOYER"), createUser("SEEKER")]);
  const job = await createJob(employer);
  await logIn(page, seeker.email, seeker.password);
  await page.goto(`/en/jobs/${job.id}`);
  const dialog = page.getByRole("dialog", { name: r.titles.JOB });
  const send = async (reason: string) => {
    await reportButton(page, job.title).click();
    await dialog.getByRole("radio", { name: reason }).check();
    await dialog.getByRole("button", { name: r.submit }).dblclick();
    await expect(dialog.getByRole("status")).toHaveText(r.sent);
  };
  await send(r.reasons.SCAM);
  await page.reload();
  await send(r.reasons.SPAM);

  const a = en.admin.reports;
  const admin = await otherPerson(browser, page);
  await logIn(admin, demo.admin);
  const secondTab = await admin.context().newPage();
  const card = (tab: Page) => tab.getByRole("main").getByRole("listitem").filter({ hasText: job.title });
  for (const tab of [admin, secondTab]) {
    await tab.goto("/en/admin/reports");
    await expect(card(tab)).toHaveCount(1);
  }
  await expect(card(admin)).toContainText(a.reasons.SCAM);
  await card(admin).getByRole("button", { name: a.resolve }).click();
  await expect(card(admin)).toHaveCount(0);
  // The other tab still offers it: the first decision stays
  await card(secondTab).getByRole("button", { name: a.dismiss }).click();
  await expect(card(secondTab)).toHaveCount(0);
  await secondTab.goto("/en/admin/reports?tab=HANDLED");
  await expect(card(secondTab)).toContainText(a.status.RESOLVED);
  await expect(card(secondTab).getByRole("button")).toHaveCount(0);
  await admin.context().close();
});
