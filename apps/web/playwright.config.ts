import "dotenv/config";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { assertTestDatabase } from "./tests/test-database";
import { testWhatsApp } from "./tests/whatsapp-env";

const databaseUrl = assertTestDatabase(process.env.DATABASE_URL);
const port = 3984;
// "localhost", not an IP address: browsers accept the site's secure login cookie there without HTTPS
const baseURL = `http://localhost:${port}`;
const ci = !!process.env.CI;
// On a developer's computer the installed Google Chrome is used; CI installs Playwright's Chromium
// The site is built without a Google Maps key, except for `npm run test:e2e:map`, which runs only the *.map.spec.ts files
const withMap = !!process.env.E2E_WITH_MAP;
const channel = ci ? undefined : "chrome";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: ci,
  testMatch: withMap ? /\.map\.spec\.ts$/ : /\.spec\.ts$/,
  workers: ci ? 2 : 4,
  // Generous, for slow CI machines: a passing test does not wait for these
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: ci ? [["github"], ["list"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    locale: "en",
    // No test talks to Google: its addresses do not exist here
    launchOptions: { args: ["--host-resolver-rules=MAP *.googleapis.com ~NOTFOUND, MAP *.gstatic.com ~NOTFOUND"] },
    trace: "retain-on-failure", screenshot: "only-on-failure",
  },
  // Files named *.phone.spec.ts or *.desktop.spec.ts run at one size only, all others at both
  projects: [
    { name: "desktop", testIgnore: withMap ? [] : [/\.phone\.spec\.ts$/, /\.map\.spec\.ts$/], use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, channel } },
    { name: "phone", testIgnore: withMap ? [] : [/\.desktop\.spec\.ts$/, /\.map\.spec\.ts$/], use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, channel } },
  ],
  webServer: {
    // Needs a build first; `npm run test:e2e` makes one
    command: `npx next start -p ${port}`,
    url: `${baseURL}/en/about`,
    // Never a server that is already running: it could be using another database
    reuseExistingServer: false,
    env: {
      DATABASE_URL: databaseUrl,
      APP_URL: baseURL,
      // No email or push message may leave the tests, even if a developer's .env has a key
      RESEND_API_KEY: "",
      EXPO_ACCESS_TOKEN: "",
      ...testWhatsApp,
      // And no file may reach a real store
      FILE_STORAGE: "local",
      LOCAL_FILES_DIR: join(tmpdir(), "baito-e2e-files"),
    },
  },
});
