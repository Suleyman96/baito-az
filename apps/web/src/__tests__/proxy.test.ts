import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { locales } from "@/i18n/config";
import { config, proxy } from "@/proxy";

const rewrite = (path: string, language = "") => proxy(new NextRequest(`http://test${path}`, { headers: { "accept-language": language } }))?.headers.get("x-middleware-rewrite");

it("shows the 404 page for an address with a zero character, in the visitor's language", () => {
  expect(rewrite("/ru/jobs/a%00b")).toBe("http://test/ru/404");
  expect(rewrite("/en?q=%00")).toBe("http://test/en/404");
  expect(rewrite("/%00", "ja")).toBe("http://test/ja/404");
  // A percent sign that was typed, followed by "00"
  expect(rewrite("/en/jobs?q=%2500")).toBeUndefined();
});

// Next.js reads the matcher while building, so it cannot use the list of languages itself
it("runs for every language", () => expect(config.matcher).toContain(`/(${locales.join("|")})/(.*)`));
