import { expect, test, type Page } from "@playwright/test";
import az from "../../src/i18n/dictionaries/az.json";
import { en, untilItWorks } from "./helpers";

const t = en.addToPhone;
const dialog = (page: Page) => page.getByRole("dialog", { name: t.title });

/** The phone menu's button, pressed until it does something: it needs the page's scripts */
async function add(page: Page, effect: () => Promise<unknown>) {
  const button = page.getByRole("button", { name: t.button });
  await page.getByRole("banner").locator("summary").filter({ visible: true }).click();
  await untilItWorks(() => button.click(), effect);
}

test("the site can be added to the home screen, in the language of the page", async ({ page, request }) => {
  await page.goto("/az");
  const address = await page.locator('link[rel="manifest"]').getAttribute("href");
  const answer = await request.get(address!);
  expect(answer.headers()["content-type"]).toContain("application/manifest+json");
  const manifest = await answer.json();
  expect(manifest).toMatchObject({ id: "/", name: "Baito", short_name: "Baito", lang: "az", start_url: "/az", display: "standalone", description: az.meta.description });
  for (const icon of manifest.icons) {
    const file = await request.get(icon.src);
    expect(file.headers()["content-type"]).toBe("image/png");
    // The size is in the first bytes of a PNG
    expect(`${(await file.body()).readUInt32BE(16)}x${(await file.body()).readUInt32BE(20)}`).toBe(icon.sizes);
  }
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "Baito");
});

test("Android's own question is asked when Chrome has one", async ({ page }) => {
  await page.goto("/en");
  await page.evaluate(() => {
    const question = Object.assign(new Event("beforeinstallprompt"), {
      prompt: async () => {
        document.title = "Asked";
        return { outcome: "dismissed" as const };
      },
    });
    window.dispatchEvent(question);
  });
  await add(page, () => expect(page).toHaveTitle("Asked", { timeout: 1000 }));
  await expect(dialog(page)).toBeHidden();
});

test("without that question an Android phone gets its steps", async ({ page }) => {
  await page.goto("/en");
  await page.evaluate(() => (window.installQuestion = undefined));
  await add(page, () => expect(dialog(page)).toBeVisible({ timeout: 1000 }));
  await expect(dialog(page).getByRole("heading", { name: t.android })).toBeVisible();
  await expect(dialog(page).getByRole("heading", { name: t.iphone })).toBeHidden();
  await dialog(page).getByRole("button", { name: en.offers.close }).click();
  await expect(dialog(page)).toBeHidden();
});

test.describe("iPhone", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });

  test("an iPhone gets its steps", async ({ page }) => {
    await page.goto("/en");
    await page.evaluate(() => (window.installQuestion = undefined));
    await add(page, () => expect(dialog(page)).toBeVisible({ timeout: 1000 }));
    await expect(dialog(page).getByRole("heading", { name: t.iphone })).toBeVisible();
    await expect(dialog(page).getByRole("heading", { name: t.android })).toBeHidden();
  });
});
