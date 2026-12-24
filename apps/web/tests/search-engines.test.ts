import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllEnvs());

async function robotsHeader(setting: string | undefined) {
  vi.stubEnv("SITE_INDEXABLE", setting);
  vi.resetModules();
  const { default: config } = await import("../next.config");
  const everyPage = (await config.headers!()).find(({ source }) => source === "/:path*")!;
  return everyPage.headers.find(({ key }) => key === "X-Robots-Tag")?.value;
}

it.each([undefined, "", "0", "true"])("asks search engines to stay away with SITE_INDEXABLE=%s", async (setting) => expect(await robotsHeader(setting)).toBe("noindex"));

it("lets search engines in with SITE_INDEXABLE=1", async () => expect(await robotsHeader("1")).toBeUndefined());
