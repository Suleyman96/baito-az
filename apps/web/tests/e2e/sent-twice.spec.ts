import { expect, test } from "@playwright/test";
import { createUser, insert, placeIn, useUpLimit } from "./db";
import { en, logIn, newPhone, untilItWorks } from "./helpers";

// React empties a form after every answer. What was chosen has to stay, also when the same form is sent again

test("a work profile that is saved twice keeps its place and pay", async ({ page }) => {
  const phone = `+994${newPhone().replace(/\D/g, "").slice(1)}`;
  const seeker = await createUser("SEEKER", { phone });
  const place = await placeIn("qax", "İlisu");
  await insert("WorkerProfile", { userId: seeker.id, primaryProfession: "waiter", locationId: place.id, district: "qax", workTypes: "{PART_TIME}", expectedPay: 6, expectedPayPeriod: "HOUR", updatedAt: new Date() });
  await logIn(page, seeker.email, seeker.password);
  await page.goto("/en/my/profile");

  const main = page.getByRole("main");
  const save = main.getByRole("button", { name: en.workerProfile.save, exact: true });
  const chosen = async () => {
    await expect(main.locator("[name=district]")).toHaveValue("qax");
    await expect(main.locator("[name=locationId]")).toHaveValue(String(place.id));
    await expect(main.locator("[name=expectedPayPeriod]")).toHaveValue("HOUR");
    await expect(main.locator("[name=primaryProfession]:checked")).toHaveValue("waiter");
  };
  await chosen();
  for (let i = 0; i < 3; i++) {
    const answered = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/my/profile"));
    await save.click();
    await answered;
    await expect(save).toBeEnabled();
    await expect(main.getByText(en.workerProfile.saved)).toBeVisible();
    // The fields are emptied only a moment after the answer
    await page.waitForTimeout(500);
    await chosen();
  }
});

test("an employer who posted too many jobs today reads why, and keeps what they wrote", async ({ page }) => {
  const employer = await createUser("EMPLOYER");
  await useUpLimit("jobDay", employer);
  await logIn(page, employer.email, employer.password);
  await page.goto("/en/jobs/new");

  const main = page.getByRole("main");
  const village = main.getByRole("combobox", { name: en.postJob.chooseVillage });
  await main.getByRole("radio", { name: en.jobType.PART_TIME }).check({ force: true });
  await untilItWorks(
    () => main.getByRole("combobox", { name: en.postJob.chooseDistrict }).selectOption({ label: en.districts.qax }),
    () => expect(village.getByRole("option", { name: "İlisu" })).toBeAttached({ timeout: 2000 }),
  );
  await village.selectOption({ label: "İlisu" });
  await main.getByRole("textbox", { name: en.postJob.titleLabel }).fill("Evening helper");
  await main.getByRole("radio", { name: en.categories.other }).check({ force: true });
  await main.getByRole("textbox", { name: en.postJob.description }).fill("Help in the evening, three days a week.");
  await main.getByRole("textbox", { name: en.postJob.contactPhone }).fill("050 123 45 67");

  const send = main.getByRole("button", { name: en.postJob.submit });
  for (let i = 0; i < 3; i++) {
    const answered = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/jobs/new"));
    await send.click();
    await answered;
    await expect(send).toBeEnabled();
    await page.waitForTimeout(500);
    await expect(main.getByRole("alert").filter({ hasText: en.postJob.errors.tooManyJobs.replace("{max}", "10") })).toBeVisible();
    await expect(main.getByRole("textbox", { name: en.postJob.titleLabel })).toHaveValue("Evening helper");
    await expect(main.getByRole("radio", { name: en.jobType.PART_TIME })).toBeChecked();
    await expect(main.locator("[name=district]")).toHaveValue("qax");
    await expect(village.locator("option:checked")).toHaveText("İlisu");
  }
});
