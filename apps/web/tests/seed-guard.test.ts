import { describe, expect, it } from "vitest";
import { planSeed } from "../prisma/seed-guard";
import { databaseTarget } from "../scripts/database-target";

const PASSWORD = "a-long-test-pass-1";
const POOLED = "postgresql://user:secret@ep-test-pooler.eu-central-1.aws.neon.tech/baito?sslmode=require&channel_binding=require";
const DIRECT = "postgresql://user:secret@ep-test.eu-central-1.aws.neon.tech/baito?sslmode=require";
const POOLED_NAME = "ep-test-pooler.eu-central-1.aws.neon.tech/baito";
const DIRECT_NAME = "ep-test.eu-central-1.aws.neon.tech/baito";

describe("a database on this computer", () => {
  it.each([
    "postgresql://user@localhost:5432/baito",
    "postgresql://user@LOCALHOST/baito",
    "postgresql://user:pass@127.0.0.1:55433/baito_e2e?schema=public",
    "postgres://user@[::1]/baito",
  ])("is seeded without further settings: %s", (url) => expect(planSeed({ DATABASE_URL: url })).toEqual({ password: "demo1234", remote: false }));

  it("keeps the documented password, which the end-to-end tests use", () =>
    expect(planSeed({ DATABASE_URL: "postgresql://user@localhost/baito", DEMO_PASSWORD: PASSWORD }).password).toBe("demo1234"));

  it("needs the permission in production", () => {
    const env = { DATABASE_URL: "postgresql://user@localhost/baito", NODE_ENV: "production" };
    expect(() => planSeed(env)).toThrow("Refusing to seed");
    expect(planSeed({ ...env, SEED_REMOTE_DB: "localhost/baito", DEMO_PASSWORD: PASSWORD }).remote).toBe(true);
  });
});

describe("any other database", () => {
  it.each([
    ["a remote host", "postgresql://user@db.example.com/baito"],
    ["a host that starts like a local one", "postgresql://user@localhost.evil.com/baito"],
    ["a host that ends like a local one", "postgresql://user@evil-localhost/baito"],
    ["a local name as the user", "postgresql://localhost@db.example.com/baito"],
    ["a local name as the password", "postgresql://user:127.0.0.1@db.example.com:5432/baito"],
    ["another port", "postgresql://user@db.example.com:6543/baito"],
    ["a test name", "postgresql://user@db.example.com/baito_e2e"],
    ["the pooled address", POOLED],
    ["the direct address", DIRECT],
  ])("is refused without permission: %s", (_, url) => {
    expect(() => planSeed({ DATABASE_URL: url, DEMO_PASSWORD: PASSWORD })).toThrow("Refusing to seed");
    expect(() => planSeed({ DATABASE_URL: url, DEMO_PASSWORD: PASSWORD, SEED_REMOTE_DB: "1" })).toThrow("Refusing to seed");
    expect(() => planSeed({ DATABASE_URL: url, DEMO_PASSWORD: PASSWORD, ALLOW_DEMO_SEED: "1" })).toThrow("Refusing to seed");
  });

  it("is seeded when it is named exactly and has its own password", () => {
    expect(planSeed({ DATABASE_URL: POOLED, SEED_REMOTE_DB: POOLED_NAME, DEMO_PASSWORD: PASSWORD })).toEqual({ password: PASSWORD, remote: true });
    expect(planSeed({ DATABASE_URL: DIRECT, SEED_REMOTE_DB: DIRECT_NAME, DEMO_PASSWORD: PASSWORD })).toEqual({ password: PASSWORD, remote: true });
  });

  it.each([
    ["the pooled name for the direct address", DIRECT, POOLED_NAME],
    ["the direct name for the pooled address", POOLED, DIRECT_NAME],
    ["another database on the same host", DIRECT, DIRECT_NAME.replace("/baito", "/baito_live")],
    ["only the host", DIRECT, DIRECT_NAME.split("/")[0]],
    ["a name without its port", "postgresql://user@db.example.com:6543/baito", "db.example.com/baito"],
    ["a name with another port", "postgresql://user@db.example.com:6543/baito", "db.example.com:6544/baito"],
  ])("is refused with %s", (_, url, name) => expect(() => planSeed({ DATABASE_URL: url, SEED_REMOTE_DB: name, DEMO_PASSWORD: PASSWORD })).toThrow("Refusing to seed"));

  it.each([undefined, "", "demo1234", "short1", "elevenchar1", "onlylettershere", "demo1234demo1234"])("is refused with the password %s", (password) =>
    expect(() => planSeed({ DATABASE_URL: DIRECT, SEED_REMOTE_DB: DIRECT_NAME, DEMO_PASSWORD: password })).toThrow("DEMO_PASSWORD"));
});

describe("an address that does not clearly name one database", () => {
  it.each([
    ["none", undefined],
    ["an empty one", ""],
    ["text", "baito"],
    ["another kind of database", "mysql://user@localhost/baito"],
    ["no host, which the environment could fill in", "postgresql:///baito"],
    ["no database", "postgresql://user@localhost"],
    ["a socket folder", "postgresql://user@%2Ftmp/baito"],
    ["two hosts", "postgresql://user@localhost,db.example.com/baito"],
    ["another host in the parameters", "postgresql://user@localhost/baito?host=db.example.com"],
    ["another port in the parameters", "postgresql://user@localhost/baito?port=6543"],
    ["a space", "postgresql://user@localhost/baito test"],
  ])("is refused, even locally: %s", (_, url) => expect(() => planSeed({ DATABASE_URL: url, DEMO_PASSWORD: PASSWORD })).toThrow("DATABASE_URL"));
});

it("never shows the address's password or the demo password", () => {
  const messages = [
    { DATABASE_URL: DIRECT, DEMO_PASSWORD: PASSWORD },
    { DATABASE_URL: DIRECT, SEED_REMOTE_DB: DIRECT_NAME, DEMO_PASSWORD: "short-one" },
    { DATABASE_URL: `${DIRECT}&host=other`, DEMO_PASSWORD: PASSWORD },
    { DATABASE_URL: "postgresql://user:secret@/baito" },
  ].map((env) => {
    try {
      planSeed(env);
      return "not refused";
    } catch (error) {
      return String(error);
    }
  });
  for (const message of messages) expect(message).not.toMatch(/not refused|secret|short-one|a-long-test-pass/);
});

it("names a database with its port only when it is not the usual one", () => {
  expect(databaseTarget("postgresql://user@db.example.com:5432/baito").name).toBe("db.example.com/baito");
  expect(databaseTarget("postgresql://user@db.example.com:6543/baito").name).toBe("db.example.com:6543/baito");
});
