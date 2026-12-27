import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "vitest/config";
import { testWhatsApp } from "./tests/whatsapp-env";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: "tests/integration/global-setup.ts",
    // One file at a time: the tests of the request limits count and clear the whole RateLimit table
    fileParallelism: false,
    setupFiles: "tests/integration/setup.ts",
    // No email or push message may leave the tests and no file may reach a real store, even if a developer's .env has the keys
    env: { ...testWhatsApp, RESEND_API_KEY: "", EXPO_ACCESS_TOKEN: "", FILE_STORAGE: "local", LOCAL_FILES_DIR: join(tmpdir(), "baito-integration-files") },
  },
});
