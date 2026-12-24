import { expect, test, type Page } from "@playwright/test";
import { createJob, createUser, insert, unreadNotifications as unread } from "./db";
import { en, logIn, openAccountMenu } from "./helpers";

// Next.js makes a page in advance when a link to it is on the screen. Until someone opens the page, nothing on it is seen

type User = Awaited<ReturnType<typeof createUser>>;

const createOffer = (employer: User, seeker: User, answer: object = {}) =>
  insert("JobOffer", { employerId: employer.id, workerId: seeker.id, message: "Can you help on Sunday?", ...answer });
const notify = (user: User, type: string, about: object) => insert("Notification", { type, sendKey: `${type}:${user.id}`, userId: user.id, ...about });

/** Waits until the browser has the page that `act` makes it load in advance, and the server has had time for more. */
async function untilPrefetched(page: Page, path: string, act: () => Promise<unknown>) {
  // Finished, not only answered: the browser breaks off what a page it is leaving was loading
  const prefetched = page.waitForEvent("requestfinished", (request) => {
    const kind = request.headers()["next-router-prefetch"];
    // "1" is only the shape of the page, the others are made for this visitor
    return new URL(request.url()).pathname === path && !!kind && kind !== "1";
  });
  await act();
  await prefetched;
  await page.waitForTimeout(500);
}

/** Shows the account menu with its links, one of them to `path` */
const onlyShowLink = (page: Page, user: User, path: string) =>
  untilPrefetched(page, path, async () => {
    await page.goto("/en");
    await openAccountMenu(page, user.name);
  });

/** A link of the account menu with its number, after a new load of the home page */
async function menuLink(page: Page, user: User, name: string) {
  await page.goto("/en");
  const menu = await openAccountMenu(page, user.name);
  return menu.getByRole("link", { name }).filter({ visible: true });
}

test("an answer stays new until the job seeker opens their applications", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const job = await createJob(employer);
  const applicationId = await insert("Application", { jobId: job.id, userId: seeker.id, status: "REVIEWED", updatedAt: new Date() });
  await notify(seeker, "APPLICATION_STATUS", { applicationId });
  await logIn(page, seeker.email, seeker.password);
  await onlyShowLink(page, seeker, "/en/my/applications");
  await expect(await menuLink(page, seeker, en.nav.myApplications)).toHaveText(new RegExp(`^${en.nav.myApplications}1`));
  expect(await unread(seeker)).toBe(1);

  await page.goto("/en/my/applications");
  await expect(page.getByRole("main")).toContainText(job.title);
  await expect(await menuLink(page, seeker, en.nav.myApplications)).toHaveText(en.nav.myApplications);
  expect(await unread(seeker)).toBe(0);
});

test("a new offer stays new until the job seeker opens the offers", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  await notify(seeker, "NEW_OFFER", { offerId: await createOffer(employer, seeker) });
  await logIn(page, seeker.email, seeker.password);
  await onlyShowLink(page, seeker, "/en/my/offers");
  await expect(await menuLink(page, seeker, en.nav.offersReceived)).toHaveText(`${en.nav.offersReceived}1`);
  expect(await unread(seeker)).toBe(1);

  await page.goto("/en/my/offers");
  await expect(page.getByText("Can you help on Sunday?")).toBeVisible();
  await expect(await menuLink(page, seeker, en.nav.offersReceived)).toHaveText(en.nav.offersReceived);
  expect(await unread(seeker)).toBe(0);
});

test("an answered offer stays new until the employer opens the offers", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const offerId = await createOffer(employer, seeker, { status: "ACCEPTED", reply: "Yes, gladly", respondedAt: new Date() });
  await notify(employer, "OFFER_REPLY", { offerId });
  await logIn(page, employer.email, employer.password);
  await onlyShowLink(page, employer, "/en/my/offers");
  await expect(await menuLink(page, employer, en.nav.offersSent)).toHaveText(`${en.nav.offersSent}1`);
  expect(await unread(employer)).toBe(1);

  await page.goto("/en/my/offers");
  await expect(page.getByText("Yes, gladly")).toBeVisible();
  await expect(await menuLink(page, employer, en.nav.offersSent)).toHaveText(en.nav.offersSent);
  expect(await unread(employer)).toBe(0);
});

test("an application stays new until the employer opens it, not only the list", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const job = await createJob(employer);
  const id = await insert("Application", { jobId: job.id, userId: seeker.id, updatedAt: new Date() });
  await notify(employer, "NEW_APPLICATION", { applicationId: id });
  await logIn(page, employer.email, employer.password);
  await untilPrefetched(page, `/en/my/applications/${id}`, async () => {
    await page.goto("/en/my/applications");
    await page.getByRole("main").getByRole("link", { name: seeker.name }).hover();
  });
  await expect(await menuLink(page, employer, en.nav.applications)).toHaveText(`${en.nav.applications}1`);
  expect(await unread(employer)).toBe(1);

  await page.goto(`/en/my/applications/${id}`);
  await expect(page.getByRole("heading", { level: 1, name: seeker.name })).toBeVisible();
  await expect(await menuLink(page, employer, en.nav.applications)).toHaveText(en.nav.applications);
  expect(await unread(employer)).toBe(0);
});

// Only the app counts it: the number next to "My jobs" is for reviewed jobs
test("the notice of an archived job stays unread until the employer opens their jobs", async ({ page }) => {
  const employer = await createUser("EMPLOYER");
  const job = await createJob(employer, { status: "ARCHIVED", archivedAt: new Date() });
  await notify(employer, "JOB_ARCHIVED", { jobId: job.id });
  await logIn(page, employer.email, employer.password);
  await onlyShowLink(page, employer, "/en/my/jobs");
  expect(await unread(employer)).toBe(1);

  await page.goto("/en/my/jobs");
  await expect(page.getByRole("main").getByRole("heading", { name: job.title })).toBeVisible();
  expect(await unread(employer)).toBe(0);
});

test("what the app loads or marks as read counts as seen", async ({ request }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const job = await createJob(employer);
  const applicationId = await insert("Application", { jobId: job.id, userId: seeker.id, status: "REVIEWED", updatedAt: new Date() });
  await notify(seeker, "NEW_OFFER", { offerId: await createOffer(employer, seeker) });
  await notify(seeker, "APPLICATION_STATUS", { applicationId });
  const login = await request.post("/api/v1/auth/login", { data: { identifier: seeker.email, password: seeker.password, deviceName: "Test phone" } });
  expect(login.ok()).toBe(true);
  const headers = { Authorization: `Bearer ${(await login.json()).token}` };

  expect(await unread(seeker)).toBe(2);
  expect((await request.get("/api/v1/me/offers", { headers })).ok()).toBe(true);
  expect(await unread(seeker)).toBe(1);
  const read = await request.post("/api/v1/me/notifications/read", { headers, data: { all: true } });
  expect(await read.json()).toEqual({ unreadCount: 0 });
});

/** Opens a page through the account menu, without a new load: the header stays, and must lose its number by itself */
async function openThroughMenu(page: Page, user: User, name: string) {
  await (await menuLink(page, user, name)).click();
  await expect(page.getByRole("main").getByText(en.offers.new, { exact: true })).toBeVisible();
  // The number on the closed menu, and the one next to the link
  await expect(page.getByRole("banner").getByText("1", { exact: true }).filter({ visible: true })).toHaveCount(0);
  const menu = await openAccountMenu(page, user.name);
  await expect(menu.getByRole("link", { name }).filter({ visible: true })).toHaveText(name);
  await expect(page.getByRole("main").getByText(en.offers.new, { exact: true })).toBeVisible();
}

test("opening new offers takes the number away at once, and they are still marked as new", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  await createOffer(employer, seeker);
  await logIn(page, seeker.email, seeker.password);
  await openThroughMenu(page, seeker, en.nav.offersReceived);
});

test("so does opening answered offers", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  await createOffer(employer, seeker, { status: "ACCEPTED", reply: "Yes, gladly", respondedAt: new Date() });
  await logIn(page, employer.email, employer.password);
  await openThroughMenu(page, employer, en.nav.offersSent);
});

test("a reviewed job is counted until the employer opens their jobs", async ({ page }) => {
  const employer = await createUser("EMPLOYER");
  const job = await createJob(employer, { status: "REJECTED", rejectReason: "The pay is missing" });
  await notify(employer, "JOB_REJECTED", { jobId: job.id });
  await logIn(page, employer.email, employer.password);
  await onlyShowLink(page, employer, "/en/my/jobs");
  await expect(await menuLink(page, employer, en.nav.myJobs)).toHaveText(`${en.nav.myJobs}1`);
  await openThroughMenu(page, employer, en.nav.myJobs);
  await expect(page.getByRole("main")).toContainText("The pay is missing");
  await expect(await menuLink(page, employer, en.nav.myJobs)).toHaveText(en.nav.myJobs);
  expect(await unread(employer)).toBe(0);
});
