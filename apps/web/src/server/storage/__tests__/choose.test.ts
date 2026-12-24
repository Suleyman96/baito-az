import { describe, expect, it } from "vitest";
import { chooseStorage, localStorageProblem } from "../choose";

const local = "postgresql://me@localhost:5432/baito";
const remote = "postgresql://me@db.example.com/baito";
const e2e = { NODE_ENV: "production", DATABASE_URL: "postgresql://me@127.0.0.1:5432/baito_e2e?schema=public", APP_URL: "http://localhost:3984" };

describe("chooseStorage", () => {
  it("uses this computer while developing and in the tests", () => {
    expect(chooseStorage({ NODE_ENV: "development", DATABASE_URL: local })).toBe("local");
    expect(chooseStorage({ ...e2e, FILE_STORAGE: "local" })).toBe("local");
  });

  it("uses Blob when a store is connected, unless this computer is insisted on", () => {
    expect(chooseStorage({ NODE_ENV: "production", VERCEL: "1", DATABASE_URL: remote, BLOB_STORE_ID: "store_1" })).toBe("blob");
    expect(chooseStorage({ DATABASE_URL: remote, BLOB_READ_WRITE_TOKEN: "x" })).toBe("blob");
    expect(chooseStorage({ NODE_ENV: "development", DATABASE_URL: local, BLOB_STORE_ID: "store_1", FILE_STORAGE: "local" })).toBe("local");
  });

  it("never keeps a real site's files on the server, whatever the settings say", () => {
    for (const env of [
      { NODE_ENV: "production", VERCEL: "1", DATABASE_URL: remote },
      { ...e2e, VERCEL: "1" },
      { ...e2e, DATABASE_URL: remote.replace("baito", "baito_e2e") },
      { ...e2e, DATABASE_URL: `${e2e.DATABASE_URL}&host=db.example.com` },
      { ...e2e, DATABASE_URL: local },
      { ...e2e, APP_URL: "https://baito.work" },
      { ...e2e, APP_URL: undefined },
      { NODE_ENV: "development", DATABASE_URL: remote },
      {},
    ]) {
      expect(() => chooseStorage({ ...env, FILE_STORAGE: "local" })).toThrow("No file storage");
      expect(() => chooseStorage(env)).toThrow("No file storage");
      expect(localStorageProblem(env)).not.toBeNull();
    }
  });

  it("does not fall back to this computer in a production build by itself", () => {
    expect(() => chooseStorage(e2e)).toThrow("No file storage");
  });
});
