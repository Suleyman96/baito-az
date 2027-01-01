import { expect, test } from "@playwright/test";
import { en, jobLink, searchFor, untilItWorks } from "./helpers";

const JOB = "Kassir (axşam növbəsi)";

test("a job can be sent to someone", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => void (document.body.dataset.shared = JSON.stringify(data)) });
  });
  await page.goto("/en");
  await searchFor(page, JOB);
  await jobLink(page, JOB).click();
  await expect(page).toHaveURL(/\/en\/jobs\/.+/);
  const share = page.getByRole("main").getByRole("button", { name: en.share.share });
  await untilItWorks(() => share.click(), () => expect(page.locator("body")).toHaveAttribute("data-shared", /./, { timeout: 1000 }));
  expect(JSON.parse((await page.locator("body").getAttribute("data-shared"))!)).toEqual({ title: JOB, url: page.url().split("?")[0] });
});

test("where nothing can be shared the address is copied", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => void (document.body.dataset.copied = text) } });
  });
  await page.goto("/en");
  await searchFor(page, JOB);
  await jobLink(page, JOB).click();
  await expect(page).toHaveURL(/\/en\/jobs\/.+/);
  const main = page.getByRole("main");
  await untilItWorks(() => main.getByRole("button", { name: en.share.share }).click(), () => expect(main.getByText(en.share.copied)).toBeVisible({ timeout: 1000 }));
  await expect(page.locator("body")).toHaveAttribute("data-copied", page.url().split("?")[0]);
});
