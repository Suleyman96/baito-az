import { expect, test } from "@playwright/test";
import { createUser } from "./db";
import { demo, en, logIn, newPerson, register } from "./helpers";

test("a job seeker turns on an alert for what they searched for, and removes it", async ({ page }) => {
  await register(page, newPerson());
  await page.goto("/en/jobs?district=qax&category=other");
  await page.getByRole("link", { name: en.alerts.cta }).click();
  await expect(page).toHaveURL("/en/my/alerts?district=qax&category=other");
  const main = page.getByRole("main");
  await expect(main).toContainText(en.alerts.none);
  await expect(main.getByRole("combobox", { name: en.alerts.district })).toHaveValue("qax");
  await expect(main.getByRole("combobox", { name: en.alerts.category })).toHaveValue("other");
  await main.getByRole("button", { name: en.alerts.add }).click();
  const alert = main.getByRole("listitem").filter({ hasText: `${en.districts.qax} · ${en.categories.other}` });
  await expect(alert).toHaveCount(1);
  await alert.getByRole("button", { name: en.alerts.remove }).click();
  await expect(main).toContainText(en.alerts.none);
});

test("a visitor logs in first and keeps what they chose; an employer is not offered any", async ({ page }) => {
  const seeker = await createUser("SEEKER");
  await page.goto("/en/jobs?district=qax");
  await page.getByRole("link", { name: en.alerts.cta }).click();
  await expect(page).toHaveURL(`/en/login?next=${encodeURIComponent("/en/my/alerts?district=qax")}`);
  await logIn(page, seeker.email, seeker.password);
  await page.context().clearCookies();
  await logIn(page, demo.restaurant);
  await page.goto("/en/jobs");
  await expect(page.getByRole("link", { name: en.map.open })).toBeVisible();
  await expect(page.getByRole("link", { name: en.alerts.cta })).toHaveCount(0);
});
