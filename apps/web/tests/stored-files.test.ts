import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { copyFromStore, copyToStore, openFilesFolder, removeOldCopies, type Store } from "../scripts/stored-files";

const NOW = new Date("2027-01-31T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
const bytes = (text: string) => new TextEncoder().encode(text);

/** A store in memory that remembers what was read */
function fakeStore(files: Record<string, string>) {
  const stored = new Map(Object.entries(files));
  const reads: string[] = [];
  const store: Store = {
    list: async () => [...stored].map(([key, text]) => ({ key, size: bytes(text).byteLength })),
    read: async (key) => (reads.push(key), stored.has(key) ? bytes(stored.get(key)!) : null),
    write: async (key, data, type) => void stored.set(key, `${type}:${new TextDecoder().decode(data)}`),
  };
  return { store, stored, reads };
}

let folder: string;
let backups: string;
beforeEach(() => {
  backups = mkdtempSync(join(tmpdir(), "baito-files-test-"));
  folder = openFilesFolder(backups);
});
afterEach(() => rmSync(backups, { recursive: true }));

it("downloads each file once, for its owner only", async () => {
  const { store, stored, reads } = fakeStore({ "files/a-1.jpg": "photo", "files/b.pdf": "cv" });
  expect(await copyFromStore(store, folder, daysAgo(1))).toEqual({ inStore: 2, downloaded: 2, deletedOnSite: 0, problems: [] });
  expect(readFileSync(join(folder, "a-1.jpg"), "utf8")).toBe("photo");
  expect(statSync(join(folder, "b.pdf")).mode & 0o777).toBe(0o600);
  expect(statSync(folder).mode & 0o777).toBe(0o700);

  stored.set("files/c.docx", "new");
  expect(await copyFromStore(store, folder, NOW)).toMatchObject({ inStore: 3, downloaded: 1 });
  expect(reads).toHaveLength(3);
  expect(statSync(join(folder, "a-1.jpg")).mtime).toEqual(NOW);
});

it("keeps the copy of a deleted file for 30 days, and touches nothing that is not ours", async () => {
  const { store, stored } = fakeStore({ "files/gone.jpg": "x", "files/stays.jpg": "y" });
  await copyFromStore(store, folder, daysAgo(31));
  stored.delete("files/gone.jpg");
  expect(await copyFromStore(store, folder, daysAgo(2))).toMatchObject({ deletedOnSite: 1 });
  for (const name of ["notes.txt", "my photo.jpg"]) {
    writeFileSync(join(folder, name), "");
    utimesSync(join(folder, name), daysAgo(99), daysAgo(99));
  }
  writeFileSync(join(folder, "cut.pdf.part"), "");
  expect(removeOldCopies(folder, daysAgo(1.5))).toBe(0);
  expect(existsSync(join(folder, "gone.jpg"))).toBe(true);
  expect(removeOldCopies(folder, NOW)).toBe(1);
  expect(readdirSync(folder).sort()).toEqual(["my photo.jpg", "notes.txt", "stays.jpg"]);
});

it("names what failed and saves the rest, and never leaves its folder", async () => {
  const { store } = fakeStore({ "files/ok.png": "ok", "files/short.png": "short", "files/../../evil.png": "evil" });
  const { read } = store;
  store.read = async (key) => (key === "files/short.png" ? bytes("s") : read(key));
  const { downloaded, problems } = await copyFromStore(store, folder, NOW);
  expect(downloaded).toBe(1);
  expect(problems.sort()).toEqual(["files/../../evil.png: unknown name", "files/short.png: 1 bytes instead of 5"]);
  expect(readdirSync(folder)).toEqual(["ok.png"]);
});

it("does not take an empty store for the truth", async () => {
  await copyFromStore(fakeStore({ "files/a.jpg": "a" }).store, folder, daysAgo(3));
  await expect(copyFromStore(fakeStore({}).store, folder, NOW)).rejects.toThrow("right store");
  expect(statSync(join(folder, "a.jpg")).mtime).toEqual(daysAgo(3));
});

it("puts back what the store had at the last copy, not what was deleted before", async () => {
  const { store, stored } = fakeStore({ "files/old.jpg": "old", "files/a.jpg": "a", "files/b.pdf": "b" });
  await copyFromStore(store, folder, daysAgo(3));
  stored.delete("files/old.jpg");
  await copyFromStore(store, folder, daysAgo(1));
  stored.delete("files/a.jpg");
  stored.delete("files/b.pdf");
  stored.set("files/new.jpg", "new");
  expect(await copyToStore(store, folder)).toEqual({ uploaded: 2, problems: [] });
  expect(Object.fromEntries(stored)).toEqual({ "files/new.jpg": "new", "files/a.jpg": "image/jpeg:a", "files/b.pdf": "application/pdf:b" });
});
