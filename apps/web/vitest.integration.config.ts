import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: "tests/integration/global-setup.ts",
    // One file at a time: the tests of the request limits count and clear the whole RateLimit table
    fileParallelism: false,
    setupFiles: "tests/integration/setup.ts",
    // No email may leave the tests, even if a developer's .env has a key
    env: { RESEND_API_KEY: "" },
  },
});
