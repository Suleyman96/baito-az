import "dotenv/config";
import { afterAll, vi } from "vitest";
import { assertTestDatabase } from "../test-database";

// Checked in every worker too, before anything connects
assertTestDatabase(process.env.DATABASE_URL);

// Only what Next.js provides around a request is replaced. Sessions, permissions and queries are the real code
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/headers", async () => {
  const { cookieJar } = await import("./request");
  return { cookies: async () => cookieJar, headers: async () => new Headers() };
});
vi.mock("next/root-params", () => ({ lang: async () => "en" }));
vi.mock("next/server", async (original) => {
  const { afterResponse } = await import("./request");
  return { ...(await original<typeof import("next/server")>()), connection: async () => {}, after: (task: () => Promise<void>) => void afterResponse.push(task()) };
});

afterAll(async () => {
  const { deleteTestUsers } = await import("./data");
  const { afterResponse } = await import("./request");
  await Promise.all(afterResponse);
  await deleteTestUsers();
});
