import { expect, test, type Page } from "@playwright/test";
import { en, jobLink, resultCount, searchFor, untilItWorks } from "./helpers";

const select = (page: Page, name: string) => page.getByRole("main").getByRole("combobox", { name });
const search = (page: Page) => page.getByRole("main").getByRole("button", { name: en.home.search, exact: true }).click();

/** The panel closes again after every search. */
const openFilters = (page: Page) =>
  expect(async () => {
    const results = page.getByRole("button", { name: en.home.showResults });
    if (!(await results.isVisible())) await page.getByLabel(new RegExp(`^${en.home.filters}`)).click({ timeout: 1000 });
    await expect(results).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });

test("a visitor searches by keyword and opens a job", async ({ page }) => {
  await searchFor(page, "Kassir");
  await expect(resultCount(page, 1)).toBeVisible();
  await jobLink(page, "Kassir").click();
  await expect(page.getByRole("heading", { level: 1, name: "Kassir (axşam növbəsi)" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Bərəkət Market" })).toBeVisible();
  await expect(page.getByRole("link", { name: en.auth.loginToApply })).toBeVisible();
});

test("category and job type narrow the list, and the filters stay in the address", async ({ page }) => {
  await page.goto("/en/jobs");
  await openFilters(page);
  await select(page, en.home.allCategories).selectOption({ label: en.categories.service });
  await select(page, en.home.allTypes).selectOption({ label: en.jobType.FULL_TIME });
  await search(page);
  await expect(resultCount(page, 1)).toBeVisible();
  await expect(jobLink(page, "Aşpaz köməkçisi")).toBeVisible();

  // A shared link shows the same search
  await page.goto(page.url());
  await openFilters(page);
  await expect(select(page, en.home.allCategories)).toHaveValue("service");
  await expect(resultCount(page, 1)).toBeVisible();

  await page.getByRole("link", { name: en.home.removeFilter.replace("{name}", en.jobType.FULL_TIME) }).click();
  await expect(resultCount(page, 3)).toBeVisible();
  await expect(jobLink(page, "Toy üçün ofisiant")).toBeVisible();
});

test("district, village and pay narrow the list", async ({ page }) => {
  await page.goto("/en/jobs");
  await openFilters(page);
  await untilItWorks(
    () => select(page, en.home.allDistricts).selectOption({ label: en.districts.balaken }),
    () => expect(select(page, en.home.allVillages).getByRole("option", { name: "Katex" })).toBeAttached({ timeout: 2000 }),
  );
  await search(page);
  await expect(resultCount(page, 2)).toBeVisible();

  await openFilters(page);
  await select(page, en.home.allVillages).selectOption({ label: "Katex" });
  await search(page);
  await expect(resultCount(page, 1)).toBeVisible();
  await expect(jobLink(page, "Sürücü")).toBeVisible();

  // That job pays 600–700 a month
  const payMin = page.getByRole("spinbutton", { name: en.home.payMin });
  await openFilters(page);
  await payMin.fill("700");
  await search(page);
  await expect(page).toHaveURL(/payMin=700/);
  await expect(resultCount(page, 1)).toBeVisible();
  await openFilters(page);
  await payMin.fill("701");
  await search(page);
  await expect(page.getByText(en.home.noResults)).toBeVisible();
});

test("a search without results can be cleared", async ({ page }) => {
  await searchFor(page, "zzzzzz");
  await expect(page.getByText(en.home.noResults)).toBeVisible();
  await page.getByRole("link", { name: en.home.clear }).first().click();
  await expect(page).toHaveURL("/en/jobs");
  await expect(page.getByRole("link", { name: en.home.next })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: en.home.searchPlaceholder })).toHaveValue("");
});

test("a search without results in one district goes on in all of them", async ({ page }) => {
  await page.goto("/en/jobs?q=Kassir&district=qax&type=PART_TIME");
  await expect(page.getByText(en.home.noResultsHint)).toBeVisible();
  await page.getByRole("link", { name: en.home.searchAllDistricts }).click();
  await expect(page).toHaveURL("/en/jobs?q=Kassir&type=PART_TIME");
  await expect(jobLink(page, "Kassir")).toBeVisible();

  // Nothing to widen without a district
  await page.goto("/en/jobs?q=zzzzzz");
  await expect(page.getByText(en.home.noResultsHint)).toBeVisible();
  await expect(page.getByRole("link", { name: en.home.searchAllDistricts })).toHaveCount(0);
});

test("the workers page shows the sample people, and says when filters leave nobody", async ({ page }) => {
  await page.goto("/en/workers");
  const main = page.getByRole("main");
  for (const name of ["Aysel", "Elvin", "Orxan", "Tural", "Sevinc", "Murad"]) await expect(main.getByText(`${name} Nümunə`)).toBeVisible();
  await page.goto("/en/workers?q=zzzzzz");
  await expect(main.getByText(en.workers.empty)).toBeVisible();
  await expect(main.getByText(en.workers.emptyAll)).toHaveCount(0);
});

test("search engines find the sitemap, and its pages open", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  const address = robots.match(/^Sitemap: (.+)$/m)![1];
  const sitemap = await request.get(address);
  expect(sitemap.headers()["content-type"]).toContain("xml");
  const pages = [...(await sitemap.text()).matchAll(/<loc>(.+?)<\/loc>/g)].map(([, page]) => page).filter((page) => new URL(page).pathname.startsWith("/az"));
  expect(pages.some((page) => page.includes("/az/jobs/"))).toBe(true);
  for (const page of pages.slice(0, 10)) expect((await request.get(page)).status(), page).toBe(200);
});

test("a shared link has a preview, and every public page names its official address", async ({ request, baseURL }) => {
  // WhatsApp and Facebook read only the first part of a page, without running its scripts
  const headers = { "user-agent": "facebookexternalhit/1.1" };
  const head = async (path: string) => (await (await request.get(path, { headers })).text()).split("</head>")[0];
  const tag = (html: string, pattern: RegExp) => html.match(pattern)?.[1];

  const job = (await (await request.get("/sitemap.xml")).text()).match(/\/en(\/jobs\/[^<"]+)</)![1];
  for (const path of ["", "/jobs", "/categories", "/companies", "/workers", "/about", "/terms", "/privacy-policy", job]) {
    const html = await head(`/en${path}?from=share`);
    const canonical = tag(html, /<link rel="canonical" href="([^"]+)"/);
    expect(canonical && new URL(canonical, baseURL).pathname, path).toBe(`/en${path}`);
    expect(canonical, path).not.toContain("?");
    for (const lang of ["az", "en", "ja", "ru"]) expect(html, path).toMatch(new RegExp(`hrefLang="${lang}" href="[^"]+/${lang}${path}"`, "i"));
    expect(tag(html, /<meta property="og:title" content="([^"]+)"/), path).toBe(tag(html, /<title>([^<]+)</));
    expect(tag(html, /<meta property="og:description" content="([^"]+)"/), path).toBeTruthy();
    const image = new URL(tag(html, /<meta property="og:image" content="([^"]+)"/)!);
    const picture = await request.get(image.pathname + image.search);
    expect(picture.headers()["content-type"], path).toBe("image/png");
  }
  // Not a page to find by searching
  expect(await head("/en/login")).not.toContain('rel="canonical"');
});
