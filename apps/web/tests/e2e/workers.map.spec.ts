import { expect, test, type Page } from "@playwright/test";
import { createUser, insert, placeIn } from "./db";
import { en, logIn, randomLetters } from "./helpers";
import { serveMap } from "./map-tiles";

const w = en.workerMap;
const map = (page: Page) => page.getByRole("region", { name: w.label });

/** People with the same name, which the search of a test finds and no other test has */
async function createWorkers(people: { profession: string; visible?: boolean }[]) {
  const name = `Mapped ${randomLetters()}`;
  const place = await placeIn("zaqatala", "Danaçı");
  for (const { profession, visible = true } of people) {
    const { id } = await createUser("SEEKER", { name });
    await insert("WorkerProfile", { userId: id, primaryProfession: profession, locationId: place.id, district: "zaqatala", workTypes: "{PART_TIME}", visible, updatedAt: new Date() });
  }
  return { name, path: `/en/map/workers?q=${encodeURIComponent(name)}` };
}

test("a pin has the profession and leads to the profile, without a name on the map", async ({ page }) => {
  const { name, path } = await createWorkers([{ profession: "waiter" }, { profession: "cook", visible: false }]);
  await serveMap(page);
  await page.goto(path);
  const pin = map(page).getByRole("button", { name: /^Waiter/ });
  await expect(pin).toHaveText(/^Waiter$/);
  await expect(page.getByRole("main").getByText(name)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: w.found.replace("{count}", "1") })).toBeVisible();

  // With the keyboard: the card gets the focus, and gives it back to its pin
  await pin.focus();
  await page.keyboard.press("Enter");
  const card = map(page).getByRole("region", { name: /^Waiter/ });
  await expect(card).toBeFocused();
  await expect(card).toContainText(w.approximateNote);
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await expect(pin).toBeFocused();

  await pin.click();
  await card.getByRole("link", { name: w.openProfile }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
});

test("people of one village share a pin that lists them", async ({ page }) => {
  const { path } = await createWorkers([{ profession: "waiter" }, { profession: "cook" }]);
  await serveMap(page);
  await page.goto(path);
  await map(page).getByRole("button", { name: w.group.replace("{count}", "2") }).click();
  const card = map(page).getByRole("region", { name: w.samePlace.replace("{count}", "2") });
  await expect(card.getByRole("link")).toHaveCount(2);
});

test("without a map the list stays", async ({ page }) => {
  const { path } = await createWorkers([{ profession: "waiter" }]);
  await page.goto(path);
  await expect(page.getByText(w.unavailableText)).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: /^Waiter/ })).toBeVisible();
});

test("the map is reached from the map of jobs, the directory and an employer's home", async ({ page }) => {
  await page.goto("/en/map");
  await page.getByRole("navigation", { name: w.show }).getByRole("link", { name: en.nav.workers }).click();
  await expect(page).toHaveURL("/en/map/workers");
  await page.goto("/en/workers?profession=waiter");
  await page.getByRole("main").getByRole("link", { name: en.map.open }).click();
  await expect(page).toHaveURL("/en/map/workers?profession=waiter");

  const employer = await createUser("EMPLOYER");
  await logIn(page, employer.email, employer.password);
  await page.goto("/en");
  await page.getByRole("main").getByRole("link", { name: en.map.open }).click();
  await expect(page).toHaveURL("/en/map/workers");
});
