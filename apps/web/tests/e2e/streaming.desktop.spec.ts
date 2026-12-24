import { expect, test } from "@playwright/test";
import { jobLink, searchFor } from "./helpers";

/**
 * Pieces that React sends for a placeholder it may already have removed: the placeholder is in the fallback of a
 * <Suspense> whose content was sent earlier. In the browser this throws "Cannot read properties of null (reading
 * 'parentNode')", but only when a frame falls in between, so the order in the answer is checked and not the browser.
 * $RC("B:1","S:1") puts content in place of a fallback, $RS("S:2","P:2") fills a placeholder.
 */
function latePieces(html: string) {
  const fallbackOf = new Map<string, string>();
  for (const [, boundary, fallback] of html.matchAll(/<template id="(B:\w+)"><\/template>([\s\S]*?)<!--\/\$-->/g)) {
    for (const [, placeholder] of fallback.matchAll(/<template id="(P:\w+)">/g)) fallbackOf.set(placeholder, boundary);
  }
  const replaced = new Set<string>();
  const late: string[] = [];
  for (const [, boundary, placeholder] of html.matchAll(/\$RC\("(B:\w+)"|\$RS\("S:\w+","(P:\w+)"/g)) {
    if (boundary) replaced.add(boundary);
    else if (replaced.has(fallbackOf.get(placeholder) ?? "")) late.push(placeholder);
  }
  // Without any, React has changed how it streams and this test no longer checks anything
  expect(replaced.size).toBeGreaterThan(0);
  return late;
}

test("the hearts of a page never arrive after what replaces them", async ({ page }) => {
  await searchFor(page, "Kassir");
  const job = (await jobLink(page, "Kassir").first().getAttribute("href"))!;
  for (const address of ["/en", "/en/map", job]) {
    const response = await page.request.get(address);
    expect(latePieces(await response.text()), address).toEqual([]);
  }
});
