import { expect, test } from "@playwright/test";
import { en, jobLink } from "./helpers";

// The tests have no Google Maps key, like a site that is set up without one. The map itself: jobs.map.spec.ts
const m = en.map;

test("without a map the page says so and lists the jobs, also by distance", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 41.63214, longitude: 46.64389 });
  const requests: { url: URL; position?: string }[] = [];
  page.on("request", (request) => requests.push({ url: new URL(request.url()), position: request.headers()["x-position"] }));
  await page.goto("/en/map?type=PART_TIME");
  await expect(page.getByText(m.unavailable)).toBeVisible();
  await expect(page.getByRole("region", { name: m.label })).toHaveCount(0);
  await expect(jobLink(page, "Kassir")).toBeVisible();
  await expect(jobLink(page, "Satış məsləhətçisi")).toHaveCount(0);

  await page.getByRole("button", { name: m.nearMe }).click();
  await page.getByRole("dialog").getByRole("button", { name: m.continue, exact: true }).click();
  await expect(page.getByRole("heading", { name: m.nearest })).toBeVisible();
  await expect(jobLink(page, "Kassir")).toContainText(/· \d+ m\d/);
  await expect(jobLink(page, "Satış məsləhətçisi")).toHaveCount(0);

  // Rounded, only in the header of this one request, and in no address
  const withPosition = requests.filter((request) => request.position !== undefined);
  expect(withPosition.map(({ url, position }) => [url.pathname, position])).toEqual([["/api/v1/jobs", "41.632,46.644"]]);
  for (const { url } of requests) expect(url.href).not.toMatch(/41\.6|46\.6/);
  expect(requests.filter(({ url }) => url.hostname !== "localhost")).toEqual([]);
});

test("a visitor who does not share the position keeps the list", async ({ page }) => {
  // The test browser answers its own question with no
  await page.goto("/en/map?q=Kassir");
  await page.getByRole("button", { name: m.nearMe }).click();
  await page.getByRole("dialog").getByRole("button", { name: m.continue, exact: true }).click();
  await page.getByRole("dialog", { name: m.refusedTitle }).getByRole("button", { name: m.withoutIt }).click();
  await expect(jobLink(page, "Kassir")).toBeVisible();
});

test("nothing leads to a map that cannot be shown", async ({ page }) => {
  for (const address of ["/en", "/en/jobs"]) {
    await page.goto(address);
    // Any job: other tests add new ones all the time
    await expect(page.locator('main a[href^="/en/jobs/"]:not([href$="/new"])').first()).toBeVisible();
    await expect(page.locator('a[href*="/map"]')).toHaveCount(0);
  }
});

test("a filter stays on the page without a map", async ({ page }) => {
  await page.goto("/en/map?type=PART_TIME");
  await page.getByRole("navigation", { name: en.home.typeLabel }).getByRole("link", { name: en.jobType.FULL_TIME }).click();
  await expect(page).toHaveURL("/en/map?type=FULL_TIME");
  await expect(jobLink(page, "Satış məsləhətçisi")).toBeVisible();
});
