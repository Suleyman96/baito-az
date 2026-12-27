import { expect, test, type Page } from "@playwright/test";
import { createJob, createUser, forgetPostedJobs, insert } from "./db";
import { demo, en, jobLink, logIn, newPerson, openAccountMenu, otherPerson, randomLetters, register, untilItWorks } from "./helpers";

test.beforeEach(forgetPostedJobs);

const main = (page: Page) => page.getByRole("main");
const oneNew = en.applications.newAnswers.replace("{count}", "1");
const isPhone = (page: Page) => page.viewportSize()!.width < 768;
const tab = (page: Page) => page.getByRole("navigation", { name: en.nav.tabs }).getByRole("link", { name: en.nav.tabApplications });

test("a hired job seeker is told about the answer and keeps the date and place when the job is closed", async ({ page, browser }) => {
  test.slow();
  const title = `Garden help ${randomLetters()}`;
  const workDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku" }).format(Date.now() + 3 * 24 * 60 * 60 * 1000);

  const employer = await otherPerson(browser, page);
  await logIn(employer, demo.restaurant);
  await employer.goto("/en/jobs/new");
  const form = main(employer);
  // The site's main offer is chosen already
  await expect(form.getByRole("radio", { name: en.jobType.ONE_DAY })).toBeChecked();
  await untilItWorks(
    () => form.getByRole("combobox", { name: en.postJob.chooseDistrict }).selectOption({ label: en.districts.qax }),
    () => expect(form.getByRole("combobox", { name: en.postJob.chooseVillage }).getByRole("option", { name: "İlisu" })).toBeAttached({ timeout: 2000 }),
  );
  await form.getByRole("combobox", { name: en.postJob.chooseVillage }).selectOption({ label: "İlisu" });
  await form.getByRole("textbox", { name: en.postJob.titleLabel }).fill(title);
  await form.getByRole("radio", { name: en.categories.other }).check({ force: true });
  await form.getByLabel(en.postJob.workDate).and(form.locator("[type=date]")).first().fill(workDate);
  await form.getByLabel(en.postJob.startTime).fill("10:00");
  await form.getByRole("spinbutton", { name: en.postJob.durationHours }).fill("5");
  await form.getByRole("textbox", { name: en.postJob.description }).fill("Water the plants and clear the leaves.");
  await form.getByRole("textbox", { name: en.postJob.contactPhone }).fill("050 123 45 67");
  await form.getByRole("button", { name: en.postJob.submit }).click();
  await expect(employer.getByRole("status").filter({ hasText: en.myJobs.created })).toBeVisible();

  const admin = await otherPerson(browser, page);
  await logIn(admin, demo.admin);
  await admin.goto("/en/admin/jobs");
  const waiting = main(admin).getByRole("listitem").filter({ hasText: title });
  await waiting.getByRole("button", { name: en.admin.approve, exact: true }).click();
  await expect(waiting).toBeHidden();
  await admin.context().close();

  const seeker = newPerson();
  await register(page, seeker);
  await page.goto(`/en/jobs?q=${encodeURIComponent(title)}`);
  await jobLink(page, title).click();
  await page.getByRole("button", { name: en.apply.submit, exact: true }).click();
  await expect(page.getByText(en.apply.already)).toBeVisible();

  await employer.goto("/en/my/applications");
  await main(employer).getByRole("link", { name: seeker.name }).click();
  await employer.getByRole("combobox", { name: en.applications.changeStatus }).selectOption({ label: en.applications.status.ACCEPTED });
  await employer.getByRole("button", { name: en.applications.save, exact: true }).click();
  await expect(main(employer).getByText(en.applications.status.ACCEPTED, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await employer.goto("/en/my/jobs");
  const own = main(employer).getByRole("listitem").filter({ hasText: title });
  await own.getByRole("button", { name: en.manageJob.close }).click();
  await expect(own).toContainText(en.myJobs.status.CLOSED);
  await employer.context().close();

  // The badge says it until the list is opened, on the phone's tab and in the menu
  await page.goto("/en");
  if (isPhone(page)) await expect(tab(page)).toHaveAccessibleName(new RegExp(oneNew));
  const menu = await openAccountMenu(page, seeker.name);
  const link = menu.getByRole("link", { name: en.nav.myApplications }).filter({ visible: true });
  await expect(link).toHaveAccessibleName(new RegExp(oneNew));
  await link.click();

  await expect(page).toHaveURL("/en/my/applications");
  const application = main(page).getByRole("listitem").filter({ hasText: title });
  await expect(application).toContainText(en.applications.hired);
  await expect(application).toContainText(en.applications.jobClosed);
  await expect(application.getByRole("link", { name: title, exact: true })).toHaveCount(0);

  // Seen now: gone at once and also after moving on
  await expect(page.getByText(oneNew)).toHaveCount(0);
  await page.goto("/en");
  await expect(page.getByText(oneNew)).toHaveCount(0);

  await page.goto("/en/my/applications");
  await application.getByRole("link", { name: en.work.seeDetails }).click();
  await expect(page).toHaveURL("/en/my/work");
  await expect(application).toContainText("10:00 · 5 h");
  await expect(application).toContainText(`İlisu, ${en.districts.qax}`);
  await expect(application.getByRole("link", { name: "+994501234567" })).toHaveAttribute("href", "tel:+994501234567");
});

test("a copy of a job keeps its type", async ({ page }) => {
  await logIn(page, demo.market);
  await page.goto("/en/my/jobs");
  await main(page).getByRole("listitem").filter({ hasText: "Kassir (axşam növbəsi)" }).getByRole("link", { name: en.manageJob.duplicate }).click();
  await expect(page).toHaveURL(/\/jobs\/new\?from=/);
  await expect(main(page).getByRole("radio", { name: en.jobType.PART_TIME })).toBeChecked();
});

test("a hired job seeker gets a chat button, or reads that the employer will write", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const chat = await createJob(employer, { status: "CLOSED", contactMethod: "WHATSAPP", contactPhone: "+994501234567" });
  const quiet = await createJob(employer, { status: "CLOSED", contactMethod: "SITE_ONLY" });
  for (const { id } of [chat, quiet]) await insert("Application", { jobId: id, userId: seeker.id, status: "ACCEPTED", updatedAt: new Date() });
  await logIn(page, seeker.email, seeker.password);
  await page.goto("/en/my/work");
  const application = ({ title }: { title: string }) => main(page).getByRole("listitem").filter({ hasText: title });
  await expect(application(chat).getByRole("link", { name: "WhatsApp: +994501234567" })).toHaveAttribute("href", "https://wa.me/994501234567");
  await expect(application(quiet)).toContainText(en.applications.employerWillContact);
  await expect(application(quiet).locator('a[href^="tel:"], a[href*="wa.me"]')).toHaveCount(0);
});
