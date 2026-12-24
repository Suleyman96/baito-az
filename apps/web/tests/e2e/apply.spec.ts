import { expect, test, type Download } from "@playwright/test";
import { demo, en, jobLink, logIn, newPerson, otherPerson, register, searchFor, untilItWorks } from "./helpers";

const JOB = "Satış məsləhətçisi";
const CV = { name: "my-cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% A CV made by the end-to-end tests\n%%EOF\n") };

test("a job seeker applies with a CV, the employer accepts, and the job seeker sees it", async ({ page, browser }) => {
  const seeker = newPerson();
  await register(page, seeker);

  // A full-time job needs a CV
  await searchFor(page, JOB);
  await jobLink(page, JOB).click();
  await expect(page.getByRole("heading", { level: 1, name: JOB })).toBeVisible();
  const jobAddress = page.url();
  await expect(page.getByText(en.apply.resumeRequired)).toBeVisible();
  await expect(page.getByRole("button", { name: en.apply.submit, exact: true })).toBeHidden();

  await page.getByRole("link", { name: en.apply.uploadResume }).click();
  await expect(page.getByRole("heading", { name: en.resume.title })).toBeVisible();
  await untilItWorks(
    () => page.getByLabel(en.resume.upload).or(page.getByLabel(en.resume.replace)).setInputFiles(CV),
    () => expect(page.getByRole("main").getByText(CV.name)).toBeVisible({ timeout: 3000 }),
  );

  await page.goto(jobAddress);
  await expect(page.getByText(en.apply.withResume.replace("{file}", CV.name))).toBeVisible();
  const message = `I can start on Monday, ${seeker.name}`;
  await page.getByRole("textbox", { name: en.apply.messageLabel }).fill(message);
  await page.getByRole("button", { name: en.apply.submit, exact: true }).click();
  await expect(page.getByText(en.apply.already)).toBeVisible();

  // The employer reads the application and downloads the CV
  const employer = await otherPerson(browser, page);
  await logIn(employer, demo.market);
  await employer.goto("/en/my/applications");
  // Proof that the server under test cannot send email
  await expect(employer.getByText(en.applications.emailOff)).toBeVisible();
  await employer.getByRole("link", { name: seeker.name }).click();
  await expect(employer.getByRole("heading", { level: 1, name: seeker.name })).toBeVisible();
  await expect(employer.getByText(message)).toBeVisible();
  await expect(employer.getByRole("link", { name: seeker.email })).toBeVisible();
  // Chromium drops a click made in the moment its PDF viewer opens in the preview, so click again like a person would
  const downloads: Download[] = [];
  employer.on("download", (file) => downloads.push(file));
  await untilItWorks(
    () => employer.getByRole("link", { name: en.applications.download }).click(),
    () => expect.poll(() => downloads.length, { timeout: 3000 }).toBeGreaterThan(0),
  );
  const [download] = downloads;
  expect(download.suggestedFilename()).toBe(CV.name);

  // The same address gives a visitor nothing
  const visitor = await otherPerson(browser, page);
  expect((await visitor.request.get(download.url())).status()).toBe(404);

  await employer.getByRole("combobox", { name: en.applications.changeStatus }).selectOption({ label: en.applications.status.ACCEPTED });
  await employer.getByRole("button", { name: en.applications.save, exact: true }).click();
  // The badge next to the applicant's name; the list of choices has the same word
  await expect(employer.getByText(en.applications.status.ACCEPTED, { exact: true }).filter({ visible: true }).first()).toBeVisible();

  await page.goto("/en/my/applications");
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: JOB })).toContainText(en.applications.seekerStatus.ACCEPTED);

  await employer.context().close();
  await visitor.context().close();
});
