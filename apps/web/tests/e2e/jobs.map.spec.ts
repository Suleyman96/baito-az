import { expect, test, type Page } from "@playwright/test";
import { demo, en, jobLink, logIn, searchFor } from "./helpers";
import { colorBelow, serveMap, TILES, WHITE } from "./map-tiles";

// The real map library on an empty map (map-tiles.ts). How the page works without a map is in map.spec.ts

const m = en.map;
const position = { latitude: 41.63214, longitude: 46.64389 };

/** The page's requests to the API and to the map's server, with their headers */
async function openMap(page: Page, path = "/en/map") {
  const requests: { url: URL; position?: string; cookie?: string }[] = [];
  page.on("request", async (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/v1/") && url.origin !== TILES) return;
    const entry: (typeof requests)[number] = { url, position: request.headers()["x-position"] };
    requests.push(entry);
    entry.cookie = (await request.allHeaders().catch(() => ({}) as Record<string, string>)).cookie;
  });
  await serveMap(page);
  await page.goto(path);
  return requests;
}

const map = (page: Page) => page.getByRole("region", { name: m.label });
const pin = (page: Page, name: string | RegExp) => map(page).getByRole("button", { name });
/** Also when it is behind the switch on phones */
const found = (page: Page) => page.getByRole("heading", { name: new RegExp(`^${m.here.split("{")[0]}`), includeHidden: true });
const ground = (page: Page) => map(page).getByRole("region", { name: en.mapControls.map, exact: true });

/** Until a circle of 1 km is much larger than a pin */
async function zoomIn(page: Page) {
  for (let i = 0; i < 3; i++) {
    await map(page).getByRole("button", { name: en.mapControls.zoomIn }).click();
    await page.waitForTimeout(500);
  }
}

/** On phones the list is behind a switch */
async function showList(page: Page) {
  const list = page.getByRole("button", { name: m.asList });
  if (await list.isVisible()) await list.click();
}

const kassir = /^Kassir \(axşam növbəsi\), 300–350 ₼ \/ month, Zaqatala/;

test("pins name job, pay and place, and open a card that leads to the job", async ({ page }) => {
  await openMap(page, "/en/map?district=zaqatala&q=Kassir");
  await expect(pin(page, kassir)).toHaveText("300–350 ₼");
  await expect(pin(page, kassir)).not.toHaveAccessibleName(new RegExp(m.approximatePlace));

  // With the keyboard: the card gets the focus, and gives it back to its pin
  await pin(page, kassir).focus();
  await page.keyboard.press("Enter");
  const card = map(page).getByRole("region", { name: "Kassir (axşam növbəsi)" });
  await expect(card).toBeFocused();
  await expect(card).toContainText("Bərəkət Market");
  await expect(card).not.toContainText(m.approximateNote);
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await expect(pin(page, kassir)).toBeFocused();

  await page.keyboard.press("Enter");
  await card.getByRole("link", { name: m.openJob }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Kassir (axşam növbəsi)" })).toBeVisible();
});

test("an approximate place looks and reads different from an exact one", async ({ page }) => {
  await openMap(page, "/en/map?district=zaqatala&q=Bağda");
  const orchard = pin(page, new RegExp(`^Bağda ağac budama, .*${m.approximatePlace}$`));
  await expect(orchard).toHaveText("≈ 35 ₼");
  // Its circle: the ground below the pin has a tint, that of an exact job has none
  await zoomIn(page);
  await expect.poll(() => colorBelow(page, orchard)).not.toEqual(WHITE);
  await orchard.click();
  await expect(map(page).getByText(m.approximateNote)).toBeVisible();

  await page.goto("/en/map?district=zaqatala&q=Kassir");
  await expect(pin(page, kassir)).toBeVisible();
  await zoomIn(page);
  expect(await colorBelow(page, pin(page, kassir))).toEqual(WHITE);
});

test("another theme keeps the map, with its pins and circles", async ({ page }) => {
  await openMap(page, "/en/map?district=zaqatala&q=Bağda");
  const orchard = pin(page, /^Bağda ağac budama/);
  await expect(orchard).toBeVisible();
  await zoomIn(page);
  await expect.poll(() => colorBelow(page, orchard)).not.toEqual(WHITE);
  const canvas = await map(page).locator("canvas").elementHandle();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(async () => Math.max(...(await colorBelow(page, orchard)))).toBeLessThan(100);
  await expect.poll(() => colorBelow(page, orchard)).not.toEqual([0, 0, 0]);
  expect(await canvas!.evaluate((element) => element.isConnected)).toBe(true);
});

test("the map names its source, and its buttons change the zoom", async ({ page }) => {
  await openMap(page, "/en/map?district=zaqatala&q=Kassir");
  await expect(map(page).getByRole("link", { name: "OpenFreeMap" })).toBeVisible();
  await expect(pin(page, kassir)).toBeVisible();
  const { x } = (await pin(page, kassir).boundingBox())!;
  await map(page).getByRole("button", { name: en.mapControls.zoomIn }).click();
  await expect.poll(async () => (await pin(page, kassir).boundingBox())!.x).not.toBe(x);
});

test("the list has the jobs of the map, and moving the map offers a new search", async ({ page }) => {
  const requests = await openMap(page, "/en/map?type=PART_TIME");
  await expect(found(page)).toBeAttached();
  await showList(page);
  await expect(jobLink(page, "Kassir")).toBeVisible();
  // The filters are the same as on the jobs page
  await expect(jobLink(page, "Satış məsləhətçisi")).toHaveCount(0);
  expect(requests.find(({ url }) => url.pathname === "/api/v1/jobs/map")?.url.searchParams.get("types")).toBe("PART_TIME");

  const asMap = page.getByRole("button", { name: m.asMap });
  if (await asMap.isVisible()) await asMap.click();
  await expect(page.getByRole("button", { name: m.searchHere })).toBeHidden();
  // Far to the north, with the keyboard
  await ground(page).focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowUp", { delay: 350 });
  await page.getByRole("button", { name: m.searchHere }).click();
  await expect(map(page).getByText(m.nothingHere)).toBeVisible();
  await showList(page);
  await page.getByRole("button", { name: m.wholeCountry }).click();
  await expect(jobLink(page, "Kassir")).toBeVisible();
});

test("pins that would cover each other become one, which comes closer or lists its jobs", async ({ page }) => {
  await openMap(page);
  const groups = map(page).getByRole("button", { name: /^\d+ jobs: / });
  await expect(groups.first()).toBeVisible();
  // Two jobs of one restaurant share a point that no zoom can part
  await page.goto("/en/map?district=sheki");
  const samePlace = map(page).getByRole("button", { name: /^\d+ jobs: / }).first();
  await samePlace.click();
  const list = map(page).getByRole("region", { name: /jobs in this place$/ });
  await expect(list.getByRole("link", { name: /Ofisiant/ }).first()).toBeVisible();
  await expect(list).toContainText(m.approximateNote);
});

test("changing a filter keeps the page's map", async ({ page }) => {
  await openMap(page);
  await expect(found(page)).toBeAttached();
  const canvas = await map(page).locator("canvas").elementHandle();
  await page.getByRole("navigation", { name: en.home.typeLabel }).getByRole("link", { name: en.jobType.FULL_TIME }).click();
  await expect(page).toHaveURL("/en/map?type=FULL_TIME");
  await showList(page);
  await expect(jobLink(page, "Aşpaz köməkçisi")).toBeVisible();
  await expect(jobLink(page, "Ofisiant")).toHaveCount(0);
  // A new map would load everything again
  expect(await canvas!.evaluate((element) => element.isConnected)).toBe(true);
});

test("a job in the list can be saved", async ({ page }) => {
  await logIn(page, demo.seeker);
  await openMap(page, "/en/map?q=Kompüter operatoru");
  await expect(found(page)).toBeAttached();
  await showList(page);
  // The phone and desktop runs share this account, so it may be saved already
  const save = page.getByRole("button", { name: en.saved.save.replace("{title}", "Kompüter operatoru") });
  const unsave = page.getByRole("button", { name: en.saved.unsave.replace("{title}", "Kompüter operatoru") });
  await expect(save.or(unsave)).toBeVisible();
  if (await save.isVisible()) await save.click();
  await expect(unsave).toBeVisible();
});

test.describe("near me", () => {
  test("asks only after an explanation, sorts by distance, and tells no address where the visitor is", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(position);
    const requests = await openMap(page);
    await expect(found(page)).toBeAttached();
    await page.getByRole("button", { name: m.nearMe }).click();
    const dialog = page.getByRole("dialog", { name: m.explainTitle });
    await expect(dialog).toContainText(m.privacy);
    await dialog.getByRole("button", { name: m.continue, exact: true }).click();

    await showList(page);
    await expect(page.getByText(m.nearestFirst)).toBeVisible();
    const rows = page.getByRole("main").getByRole("listitem").filter({ has: page.locator('[href*="/jobs/"]') }).filter({ visible: true });
    await expect(rows.first()).toContainText(/· \d+ m\d/);
    await expect(jobLink(page, "Bağda ağac budama")).toContainText("≈");

    // The map searches a wide rectangle; the position itself is not sent anywhere
    expect(requests.filter((request) => request.position)).toEqual([]);
    for (const { url } of requests) expect(decodeURIComponent(url.href)).not.toMatch(/41\.63[12]|46\.64[34]/);
    const storage = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href]));
    expect(storage).not.toMatch(/41\.6|46\.6/);

    await page.getByRole("button", { name: m.forget }).click();
    await expect(page.getByText(m.nearestFirst)).toBeHidden();
  });

  test("a refusal is explained and changes nothing", async ({ page }) => {
    // Headless Chrome answers the browser's question with no
    await openMap(page, "/en/map?q=Kassir");
    await expect(found(page)).toBeAttached();
    await page.getByRole("button", { name: m.nearMe }).click();
    await page.getByRole("dialog").getByRole("button", { name: m.continue, exact: true }).click();
    const refused = page.getByRole("dialog", { name: m.refusedTitle });
    await expect(refused).toBeVisible();
    await refused.getByRole("button", { name: m.withoutIt }).click();
    await expect(pin(page, kassir)).toBeVisible();
    await expect(page.getByRole("button", { name: m.nearMe })).toBeVisible();
  });
});

test.describe("a map that breaks", () => {
  const expectList = async (page: Page) => {
    await expect(page.getByText(m.unavailable)).toBeVisible();
    await expect(map(page)).toHaveCount(0);
    await expect(jobLink(page, "Kassir")).toBeVisible();
  };

  test("gives way to the list without WebGL", async ({ page }) => {
    await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
    await openMap(page, "/en/map?q=Kassir");
    await expectList(page);
  });

  test("gives way to the list when it has no tiles at all", async ({ page }) => {
    await serveMap(page, { source: false });
    await page.goto("/en/map?q=Kassir");
    await expectList(page);
  });

  test("bears a tile that is missing", async ({ page }) => {
    const missing = page.waitForResponse((response) => response.url().endsWith(".pbf") && response.status() === 404);
    await openMap(page, "/en/map?q=Kassir");
    await missing;
    await expect(pin(page, kassir)).toBeVisible();
    await expect(page.getByText(m.unavailable)).toHaveCount(0);
  });
});

test("a company's page has a map with its pin", async ({ page }) => {
  await serveMap(page);
  await searchFor(page, "Kassir");
  await jobLink(page, "Kassir").click();
  const onMap = page.getByRole("region", { name: en.companies.mapOf.replace("{name}", "Bərəkət Market") });
  await expect(onMap).toBeVisible();
  await expect(page.getByRole("img", { name: en.mapControls.pin, exact: true })).toBeVisible();
});

test("the map is loaded only on its own page, which the site leads to", async ({ page }, { project }) => {
  const requests = await openMap(page, "/en");
  if (project.name === "phone") await page.getByRole("navigation", { name: en.nav.tabs }).getByRole("link", { name: en.nav.tabMap }).click();
  else {
    await page.goto("/en/jobs?type=PART_TIME");
    expect(requests.filter(({ url }) => url.origin === TILES)).toEqual([]);
    await page.getByRole("main").getByRole("link", { name: m.open }).click();
    await expect(page).toHaveURL("/en/map?type=PART_TIME");
  }
  await expect(page).toHaveURL(/\/en\/map/);
  await expect(found(page)).toBeAttached();
});

test("on a page zoomed to 400 %, the map leaves room to scroll past it", async ({ page }) => {
  await openMap(page, "/en/map?q=Kassir");
  await expect(pin(page, kassir)).toBeVisible();
  await page.addStyleTag({ content: "main { min-height: 300vh }" });
  const wheel = async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await ground(page).scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);
    const { x, y, width, height } = (await map(page).boundingBox())!;
    await page.mouse.move(x + width / 3, y + height / 2);
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(500);
    return (await page.evaluate(() => window.scrollY)) - before;
  };
  expect(await wheel()).toBe(0);

  // Zooming in while the page is open
  await page.setViewportSize({ width: 320, height: 256 });
  await expect.poll(wheel).toBeGreaterThan(0);
  expect((await map(page).boundingBox())?.height).toBeLessThan(200);
});
