import { expect, test } from "@playwright/test";
import { createJob, createUser, insert } from "./db";
import { en, logIn } from "./helpers";

test("the chosen stars stay when the server refuses the review, and are sent with the next one", async ({ page }) => {
  const [seeker, employer] = await Promise.all([createUser("SEEKER"), createUser("EMPLOYER")]);
  const now = new Date();
  const job = await createJob(employer, { status: "COMPLETED", completedAt: now });
  await insert("Application", { jobId: job.id, userId: seeker.id, status: "ACCEPTED", updatedAt: now });
  await logIn(page, seeker.email, seeker.password);
  await page.goto("/en/my/reviews");

  const main = page.getByRole("main");
  const stars = main.getByRole("radio", { name: en.reviews.star.replace("{count}", "4") });
  const comment = main.getByRole("textbox", { name: en.reviews.commentLabel });
  const send = main.getByRole("button", { name: en.reviews.submit });
  await stars.check({ force: true });
  // Long enough for the browser's own check, but only spaces for the server's
  await comment.fill("      ");
  await send.click();
  await expect(main.getByRole("alert")).toHaveText(en.reviews.errors.commentShort);
  await expect(stars).toBeChecked();

  await comment.fill("Paid on time, a friendly team");
  await send.click();
  await expect(main.getByText("Paid on time, a friendly team")).toBeVisible();
  await expect(main.getByText(en.reviews.pendingEmpty)).toBeVisible();
});
