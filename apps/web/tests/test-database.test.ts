import { describe, expect, it } from "vitest";
import { assertTestDatabase } from "./test-database";

describe("assertTestDatabase", () => {
  it.each([
    "postgresql://baito@127.0.0.1:55433/baito_e2e?schema=public",
    "postgresql://user:pass@localhost:5432/baito_test",
    "postgres://user@[::1]/anything_e2e",
  ])("accepts %s", (url) => expect(assertTestDatabase(url)).toBe(url));

  it.each([
    ["no address", undefined],
    ["an empty address", ""],
    ["text that is not an address", "baito_e2e"],
    ["another kind of database", "mysql://user@localhost/baito_e2e"],
    ["the development database", "postgresql://user@localhost:5432/baito"],
    ["a name that only contains the word", "postgresql://user@localhost/baito_e2e_live"],
    ["a remote host", "postgresql://user@db.example.com/baito_e2e"],
    ["a remote host that starts like a local one", "postgresql://user@localhost.example.com/baito_e2e"],
    ["a remote host hidden in the parameters", "postgresql://user@localhost/baito_e2e?host=db.example.com"],
  ])("refuses %s", (_, url) => expect(() => assertTestDatabase(url)).toThrow("Refusing to run the tests"));
});
