import { defineConfig } from "vitest/config";

export default defineConfig({
  // Resolve the "@/..." alias from tsconfig.json
  resolve: { tsconfigPaths: true },
  // Tests that need a database are in tests/integration, with their own config
  test: { include: ["src/**/*.test.ts", "tests/*.test.ts"] },
});
