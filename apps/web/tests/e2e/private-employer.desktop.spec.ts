import { expect, test } from "@playwright/test";
import { demo, en, jobLink, logIn, otherPerson, searchFor } from "./helpers";

const exact = { latitude: "41.627431", longitude: "46.636829" };

test("a private employer's public page shows no exact map point", async ({ page, browser }) => {
  await logIn(page, demo.privatePerson);
  await page.goto("/en/account");
  const company = page.getByRole("main").locator("form").filter({ has: page.getByRole("textbox", { name: en.account.companyPhone }) });
  // Tests have no Google Maps key, so the point goes straight into the fields that the map fills in
  for (const [name, value] of Object.entries(exact)) {
    await company.locator(`input[name="${name}"]`).evaluate((input: HTMLInputElement, v) => (input.value = v), value);
  }
  await company.getByRole("button", { name: en.account.save, exact: true }).click();
  await expect(company.getByText(en.account.saved)).toBeVisible();

  const visitor = await otherPerson(browser, page);
  await searchFor(visitor, "Bağda ağac budama");
  await jobLink(visitor, "Bağda ağac budama").click();
  // Rows of the list name the employer too, so be sure that this is the job's own page
  await expect(visitor.getByRole("heading", { level: 1, name: "Bağda ağac budama" })).toBeVisible();
  const address = visitor.getByRole("link", { name: "Kamran Əliyev", exact: true });
  await expect(address).toBeVisible();
  const pages = [visitor.url(), (await address.getAttribute("href"))!];
  for (const url of pages) {
    await visitor.goto(url);
    await expect(visitor.getByText(en.companies.approximateLocation)).toBeVisible();
    await expect(visitor.getByRole("link", { name: en.companies.openInMaps })).toBeHidden();
    // Not in the source either: neither the exact point nor the pin of the demo job (41.6274, 46.6368)
    const source = await (await visitor.request.get(url)).text();
    expect(source).toContain("Kamran");
    expect(source).not.toMatch(/41\.627|46\.636/);
  }

  // A company does show its exact place, so the checks above look for the right things
  await searchFor(visitor, "Kassir");
  await jobLink(visitor, "Kassir").click();
  await expect(visitor.getByRole("link", { name: en.companies.openInMaps })).toHaveAttribute("href", /41\.6325/);
  await visitor.context().close();
});
