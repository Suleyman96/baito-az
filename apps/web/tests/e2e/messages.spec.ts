import { expect, test, type Page } from "@playwright/test";
import { createJob, createUser, insert } from "./db";
import { en, logIn, otherPerson } from "./helpers";

const m = en.messages;
const main = (page: Page) => page.getByRole("main");
const field = (page: Page) => page.getByRole("textbox", { name: m.label });
const messagesIcon = (page: Page) => page.getByRole("banner").getByRole("link", { name: m.title }).filter({ visible: true });
const newIn = (count: number) => `${m.title}, ${m.unreadChats.replace("{count}", String(count))}`;

async function write(page: Page, text: string) {
  await field(page).fill(text);
  await page.getByRole("button", { name: m.send, exact: true }).click();
}

async function hiredPair(status = "ACCEPTED") {
  const [employer, seeker] = await Promise.all([createUser("EMPLOYER"), createUser("SEEKER")]);
  const job = await createJob(employer);
  const applicationId = await insert("Application", { jobId: job.id, userId: seeker.id, status, updatedAt: new Date() });
  return { employer, seeker, job, applicationId };
}

test("once the application is accepted, both write to each other and see new messages without a reload", async ({ page, browser }) => {
  const { employer, seeker, job, applicationId } = await hiredPair("NEW");
  await logIn(page, employer.email, employer.password);
  await page.goto(`/en/my/applications/${applicationId}`);
  await expect(page.getByRole("link", { name: m.write })).toHaveCount(0);
  await page.getByRole("button", { name: en.applications.accept, exact: true }).click();
  await page.getByRole("link", { name: m.write }).click();
  await expect(page.getByRole("heading", { level: 1, name: seeker.name })).toBeVisible();
  await expect(page.getByText(job.title).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(m.emptyChat)).toBeVisible();
  await write(page, "Can you come at nine?\nBring gloves.");
  await expect(page.getByRole("listitem").filter({ hasText: "Can you come at nine?" })).toHaveText(/Bring gloves\.\s*\d\d:\d\d$/);
  await expect(field(page)).toHaveValue("");

  const other = await otherPerson(browser, page);
  await logIn(other, seeker.email, seeker.password);
  await expect(messagesIcon(other)).toHaveAccessibleName(newIn(1));
  await messagesIcon(other).click();
  const line = main(other).locator(`a[href="/en/my/messages/${employer.id}"]`).filter({ visible: true });
  await expect(line).toContainText("Can you come at nine?");
  await expect(line).toContainText(m.unread.replace("{count}", "1"));
  await line.click();
  await expect(other.getByRole("heading", { level: 1, name: `Company ${employer.name}` })).toBeVisible();
  await write(other, "Yes, I will");
  // The employer's page is still open
  await expect(page.getByRole("listitem").filter({ hasText: "Yes, I will" })).toBeVisible();
  await expect(page.locator("[data-announcer]")).toContainText("Yes, I will");

  // On a phone the conversation covers the header and the tab bar, which are back afterwards
  const phone = other.viewportSize()!.width < 768;
  if (phone) await expect(other.getByRole("banner")).toBeHidden();
  await other.getByRole("link", { name: m.all }).click();
  await expect(other).toHaveURL("/en/my/messages");
  await expect(other.getByRole("banner")).toBeVisible();
  if (phone) await expect(other.getByRole("navigation", { name: en.nav.tabs })).toBeVisible();
  await expect(messagesIcon(other)).toHaveAccessibleName(m.title);
  await expect(main(other).getByRole("listitem").filter({ visible: true })).toContainText(`${m.you} Yes, I will`);
  await other.context().close();
});

test("a job seeker finds the way to write in their applications and work", async ({ page }) => {
  const { employer, seeker } = await hiredPair();
  await logIn(page, seeker.email, seeker.password);
  for (const address of ["/en/my/applications", "/en/my/work"]) {
    await page.goto(address);
    await main(page).getByRole("link", { name: new RegExp(`^${m.write} ?: Company ${employer.name}$`) }).click();
    await expect(page).toHaveURL(`/en/my/messages/${employer.id}`);
  }
});

test("a message that did not go out stays with a way to send it again, and is saved once", async ({ page, context }) => {
  const { employer, seeker } = await hiredPair();
  await logIn(page, employer.email, employer.password);
  await page.goto(`/en/my/messages/${seeker.id}`);
  await expect(page.getByText(m.emptyChat)).toBeVisible();
  await write(page, "First");
  await expect(page.getByRole("listitem").filter({ hasText: "First" })).toHaveText(/\d\d:\d\d$/);
  await context.setOffline(true);
  await write(page, "Second");
  await expect(page.getByRole("alert").filter({ hasText: m.errors.offline })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: m.retry }).click();
  await expect(page.getByRole("button", { name: m.retry })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: "Second" })).toHaveCount(1);
});

test("a long conversation starts at its end and shows earlier messages on request", async ({ page }) => {
  const { employer, seeker } = await hiredPair();
  const conversationId = await insert("Conversation", { employerId: employer.id, seekerId: seeker.id, lastSeq: 70 });
  await Promise.all(Array.from({ length: 70 }, (_, i) => insert("Message", { conversationId, seq: i + 1, fromEmployer: i % 2 === 0, text: `Line ${i + 1}.`, clientKey: `key-${i + 100}` })));
  await logIn(page, seeker.email, seeker.password);
  await page.goto(`/en/my/messages/${employer.id}`);
  await expect(page.getByText("Line 70.")).toBeInViewport();
  await expect(page.getByText("Line 21.")).toBeAttached();
  await expect(page.getByText("Line 20.")).toHaveCount(0);
  await page.getByRole("button", { name: m.older }).click();
  await expect(page.getByText("Line 1.")).toBeAttached();
  await expect(page.getByRole("button", { name: m.older })).toHaveCount(0);
});

test("someone who is not part of it finds nothing", async ({ page }) => {
  const { employer } = await hiredPair();
  const stranger = await createUser("SEEKER");
  await logIn(page, stranger.email, stranger.password);
  await page.goto(`/en/my/messages/${employer.id}`);
  await expect(field(page)).toHaveCount(0);
  await expect(page.getByText(`Company ${employer.name}`)).toHaveCount(0);
  await page.goto("/en/my/messages");
  await expect(main(page).getByText(m.emptySeeker)).toBeVisible();
});

test("a message can be reported, and only someone who wrote one", async ({ page }) => {
  const { employer, seeker } = await hiredPair();
  await logIn(page, seeker.email, seeker.password);
  await page.goto(`/en/my/messages/${employer.id}`);
  await expect(field(page)).toBeVisible();
  const report = page.getByRole("button", { name: `${en.report.button}: Company ${employer.name}` });
  await expect(report).toHaveCount(0);
  const conversationId = await insert("Conversation", { employerId: employer.id, seekerId: seeker.id, lastSeq: 1 });
  await insert("Message", { conversationId, seq: 1, fromEmployer: true, text: "Send me money first", clientKey: "key-00001" });
  await report.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(m.reportNote);
  await dialog.getByRole("radio", { name: en.report.reasons.SCAM }).check();
  await dialog.getByRole("button", { name: en.report.submit }).click();
  await expect(dialog.getByText(en.report.sent)).toBeVisible();
});
