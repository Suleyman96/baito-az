import { expect, test } from "@playwright/test";
import { demo, en, jobLink, logIn, newPerson, otherPerson, register, searchFor } from "./helpers";
import { colorBelow, serveMap, WHITE } from "./map-tiles";

const JOB = "Bağda ağac budama";
const ADDRESS = "Gizli küçə 7, Zaqatala";
const exact = { latitude: "41.627431", longitude: "46.636829" };

test("a private employer's exact map point and address are not public; the accepted job seeker gets the address", async ({ page, browser }) => {
  await logIn(page, demo.privatePerson);
  await page.goto("/en/account");
  const company = page.getByRole("main").locator("form").filter({ has: page.getByRole("textbox", { name: en.account.companyPhone }) });
  await expect(company.getByText(en.account.addressHint)).toBeVisible();
  await company.getByRole("textbox", { name: en.account.address }).fill(ADDRESS);
  // The tests have no map here, so the point goes straight into the fields that the map fills in
  await expect(company.getByText(en.account.mapUnavailable)).toBeVisible();
  for (const [name, value] of Object.entries(exact)) {
    await company.locator(`input[name="${name}"]`).evaluate((input: HTMLInputElement, v) => (input.value = v), value);
  }
  await company.getByRole("button", { name: en.account.save, exact: true }).click();
  await expect(company.getByText(en.account.saved)).toBeVisible();

  const visitor = await otherPerson(browser, page);
  await serveMap(visitor);
  await searchFor(visitor, JOB);
  await jobLink(visitor, JOB).click();
  // Rows of the list name the employer too, so be sure that this is the job's own page
  await expect(visitor.getByRole("heading", { level: 1, name: JOB })).toBeVisible();
  const profile = visitor.getByRole("link", { name: "Kamran Əliyev", exact: true });
  await expect(profile).toBeVisible();
  const pages = [visitor.url(), (await profile.getAttribute("href"))!];
  for (const url of pages) {
    await visitor.goto(url);
    await expect(visitor.getByText(en.companies.approximateLocation)).toBeVisible();
    await expect(visitor.getByRole("link", { name: en.companies.openInMaps })).toBeHidden();
    // The map has a circle around the area, and no pin
    const area = visitor.getByRole("region", { name: en.companies.mapOf.replace("{name}", "Kamran Əliyev") });
    await area.scrollIntoViewIfNeeded();
    await expect.poll(() => colorBelow(visitor, area)).not.toEqual(WHITE);
    await expect(visitor.getByRole("img", { name: en.mapControls.pin, exact: true })).toHaveCount(0);
    // Not in the source either: neither the exact point nor the pin of the demo job (41.6274, 46.6368)
    const source = await (await visitor.request.get(url)).text();
    expect(source).toContain("Kamran");
    expect(source).not.toMatch(/41\.627|46\.636/);
    expect(source).not.toContain("Gizli");
  }

  // An applicant sees the address only after they are accepted
  const seeker = await otherPerson(browser, page);
  const person = newPerson();
  await register(seeker, person);
  await seeker.goto(pages[0]);
  await seeker.getByRole("button", { name: en.apply.submit, exact: true }).click();
  await expect(seeker.getByText(en.apply.already)).toBeVisible();
  const readAsSeeker = async (url: string) => (await seeker.request.get(url)).text();
  for (const url of [...pages, "/en/my/applications", "/en/my/work"]) expect(await readAsSeeker(url)).not.toContain("Gizli");

  await page.goto("/en/my/applications");
  await page.getByRole("link", { name: person.name }).click();
  await page.getByRole("button", { name: en.applications.accept, exact: true }).click();
  await expect(page.getByText(en.applications.accepted)).toBeVisible();
  await expect(page.getByText(en.applications.status.ACCEPTED, { exact: true }).filter({ visible: true }).first()).toBeVisible();

  await seeker.goto("/en/my/work");
  await expect(seeker.getByRole("listitem").filter({ hasText: JOB })).toContainText(ADDRESS);
  await seeker.goto(pages[0]);
  await expect(seeker.getByText(ADDRESS)).toBeVisible();
  for (const url of pages) expect(await (await visitor.request.get(url)).text()).not.toContain("Gizli");
  await seeker.context().close();

  // A company does show its exact place, so the checks above look for the right things
  await searchFor(visitor, "Kassir");
  await jobLink(visitor, "Kassir").click();
  await expect(visitor.getByRole("link", { name: en.companies.openInMaps })).toHaveAttribute("href", /41\.6325/);
  await visitor.context().close();
});
