import { expect, test } from "@playwright/test";
import { createUser, insert } from "./db";
import { en, logIn, otherPerson } from "./helpers";

test("a job seeker cancels an accepted offer, and the employer sees it", async ({ page, browser }) => {
  const [employer, seeker] = [await createUser("EMPLOYER"), await createUser("SEEKER")];
  await insert("JobOffer", { employerId: employer.id, workerId: seeker.id, message: "Can you help on Sunday?", status: "ACCEPTED", respondedAt: new Date() });

  await logIn(page, seeker.email, seeker.password);
  await page.goto("/en/my/offers");
  const offer = page.getByRole("main").getByRole("listitem").filter({ hasText: "Can you help on Sunday?" });
  const confirm = offer.getByRole("button", { name: en.offers.cancelConfirm });
  await expect(confirm).toBeHidden();
  await offer.getByText(en.offers.cancel).click();
  await expect(offer).toContainText(en.offers.cancelNote);
  await confirm.click();
  await expect(offer).toContainText(en.offers.status.CANCELLED);
  await expect(confirm).toHaveCount(0);

  const other = await otherPerson(browser, page);
  await logIn(other, employer.email, employer.password);
  await other.goto("/en/my/notifications");
  await other.getByRole("link", { name: en.notifications.events.OFFER_CANCELLED.replace("{name}", seeker.name) }).click();
  await expect(other).toHaveURL("/en/my/offers");
  await expect(other.getByRole("main").getByRole("listitem")).toContainText(en.offers.status.CANCELLED);
  await other.context().close();
});
