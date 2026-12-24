import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backupName, isSourceOf, nextRemoval, openBackupFolder, readBackupName, removeOldBackups } from "../scripts/backup-files";
import { connectionEnv } from "../scripts/postgres-tools";

const REAL = "postgresql://owner:p%40ss%2Fword@ep-real.eu-central-1.aws.neon.tech/baito?sslmode=require&channel_binding=require";
const NOW = new Date("2026-12-31T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

let home: string;
beforeEach(() => void (home = realpathSync(mkdtempSync(join(tmpdir(), "baito-backup-test-")))));
afterEach(() => rmSync(home, { recursive: true }));

describe("the name of a backup", () => {
  it("tells the database and the time, and nothing secret", () => {
    const name = backupName(REAL, NOW);
    expect(name).toBe("baito-backup_ep-real.eu-central-1.aws.neon.tech_5432_baito_20261231T120000Z.dump");
    expect(readBackupName(name)).toEqual({ host: "ep-real.eu-central-1.aws.neon.tech", port: "5432", database: "baito", madeAt: NOW });
  });

  it("finds the source again, however this computer is called", () => {
    expect(isSourceOf(backupName(REAL, NOW), REAL.replace("ep-real", "EP-REAL").replace("/baito", ":5432/baito"))).toBe(true);
    expect(isSourceOf(backupName(REAL, NOW), REAL.replace("ep-real", "ep-new"))).toBe(false);
    const local = backupName("postgresql://me@127.0.0.1:55433/some_db", NOW);
    expect(isSourceOf(local, "postgresql://other@localhost:55433/some_db")).toBe(true);
    expect(isSourceOf(local, "postgresql://me@localhost:55433/other_db")).toBe(false);
  });
});

it("deletes only our own files older than 30 days", () => {
  const old = backupName(REAL, daysAgo(30.01));
  const kept = [
    backupName(REAL, daysAgo(30)),
    backupName(REAL, daysAgo(1)),
    "photo.jpg",
    "baito-backup.dump",
    `copy of ${old}`,
    `${old}.txt`,
    "baito-backup_localhost_5432_baito_20201399T000000Z.dump",
  ];
  for (const name of [old, `${old}.part`, ...kept]) writeFileSync(join(home, name), "");
  const folder = backupName(REAL, daysAgo(40));
  mkdirSync(join(home, folder));

  expect(removeOldBackups(home, NOW).sort()).toEqual([old, `${old}.part`]);
  expect(readdirSync(home).sort()).toEqual([...kept, folder].sort());
  expect(nextRemoval(home)).toEqual(NOW);
});

describe("the folder of the backups", () => {
  it("is created for its owner only", () => {
    const folder = openBackupFolder("", home);
    expect(folder).toBe(join(home, "BaitoBackups"));
    expect(statSync(folder).mode & 0o777).toBe(0o700);
  });

  it("is refused when others can read it", () => {
    const folder = join(home, "open");
    mkdirSync(folder);
    chmodSync(folder, 0o755);
    expect(() => openBackupFolder(folder, home)).toThrow("Other people");
  });

  it.each(["Desktop/backups", "Documents", "Library/Mobile Documents/x"])("is refused where it can be synced: %s", (name) => {
    expect(() => openBackupFolder(join(home, name), home)).toThrow("copied to a cloud");
    expect(existsSync(join(home, name))).toBe(false);
  });

  it("is refused inside a repository, also through a link", () => {
    mkdirSync(join(home, "repo/.git"), { recursive: true });
    symlinkSync(join(home, "repo"), join(home, "link"));
    expect(() => openBackupFolder(join(home, "repo/a/b"), home)).toThrow("Git repository");
    expect(() => openBackupFolder(join(home, "link/a"), home)).toThrow("Git repository");
    expect(() => openBackupFolder("backups", home)).toThrow("full path");
  });
});

describe("the connection", () => {
  it("takes everything from the address, and always checks a remote server", () => {
    const env = connectionEnv(REAL, { PATH: "/bin", PGHOSTADDR: "10.0.0.1", PGSERVICE: "x", DATABASE_URL: REAL });
    expect(env).toMatchObject({ PATH: "/bin", PGHOST: "ep-real.eu-central-1.aws.neon.tech", PGPORT: "5432", PGUSER: "owner", PGPASSWORD: "p@ss/word", PGDATABASE: "baito", PGSSLMODE: "verify-full" });
    expect(env).not.toHaveProperty("PGHOSTADDR");
    expect(env).not.toHaveProperty("PGSERVICE");
    expect(env).not.toHaveProperty("DATABASE_URL");
  });

  it("refuses the pooled address and one that could open another database", () => {
    expect(() => connectionEnv(REAL.replace("ep-real", "ep-real-pooler"), {})).toThrow("pooled");
    expect(() => connectionEnv(`${REAL}&host=elsewhere`, {})).toThrow("not allowed");
  });
});
