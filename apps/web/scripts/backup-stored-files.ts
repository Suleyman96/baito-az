import { get, list, put } from "@vercel/blob";
import { ask } from "./ask";
import { KEEP_DAYS, openBackupFolder } from "./backup-files";
import { keepOutOfTimeMachine } from "./time-machine";
import { copyFromStore, copyToStore, openFilesFolder, removeOldCopies, type Store } from "./stored-files";

// npm run files:backup               copies new photos and CVs of the real site into the private folder of the backups
// npm run files:backup -- --restore  puts them back into a store that lost them
// Asks for the store's token without showing it, unless BLOB_READ_WRITE_TOKEN is set. Reads no .env. docs/deploy.md, "Backups"

const access = "private";

const blobStore = (token: string): Store => ({
  async list() {
    const files: { key: string; size: number }[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ token, prefix: "files/", cursor });
      files.push(...page.blobs.map(({ pathname, size }) => ({ key: pathname, size })));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return files;
  },
  async read(key) {
    const file = await get(key, { token, access });
    return file?.statusCode === 200 ? new Uint8Array(await new Response(file.stream).arrayBuffer()) : null;
  },
  async write(key, data, contentType) {
    await put(key, Buffer.from(data), { token, access, contentType, addRandomSuffix: false, allowOverwrite: false });
  },
});

async function readToken() {
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.stdin.isTTY) throw new Error("BLOB_READ_WRITE_TOKEN is not set.");
  const token = process.env.BLOB_READ_WRITE_TOKEN || (await ask("Paste the read-write token of the file store and press Enter (nothing is shown): ", { hidden: true }));
  if (!/^vercel_blob_rw_\w+$/.test(token.trim())) throw new Error("This is not a read-write token: those start with vercel_blob_rw_.");
  return token.trim();
}

async function main() {
  // Everything created from here on is readable by this user only
  process.umask(0o077);
  const backups = openBackupFolder();
  keepOutOfTimeMachine(backups);
  const folder = openFilesFolder(backups);
  const restore = process.argv.includes("--restore");
  // First, because the promise about old copies also holds on a day when the rest fails
  const removed = restore ? 0 : removeOldCopies(folder, new Date());
  if (removed > 0) console.log(`Deleted, gone from the site for more than ${KEEP_DAYS} days: ${removed}`);

  const store = blobStore(await readToken());
  let problems: string[];
  if (restore) {
    const result = await copyToStore(store, folder);
    console.log(`Put back into the store: ${result.uploaded}`);
    ({ problems } = result);
  } else {
    const result = await copyFromStore(store, folder, new Date());
    console.log(`In the store: ${result.inStore}. New copies: ${result.downloaded}. Kept for now, though deleted on the site: ${result.deletedOnSite}`);
    console.log(`Folder: ${folder}. Run this again within ${KEEP_DAYS} days: old copies are deleted only when it runs.`);
    ({ problems } = result);
  }
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) throw new Error(`Failed: ${problems.length}. Run it again.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
