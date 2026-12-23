import "dotenv/config";

// The tests add and remove their own rows, but still only in a local database meant for testing
const url = new URL(process.env.DATABASE_URL ?? "postgresql://unset");
if (!["localhost", "127.0.0.1"].includes(url.hostname) || !/_(api|e2e|test)$/.test(url.pathname)) {
  throw new Error("Refusing to run: DATABASE_URL must be a local database named *_api, *_e2e or *_test");
}
