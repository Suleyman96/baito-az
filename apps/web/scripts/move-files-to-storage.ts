import "dotenv/config";
import { db } from "../src/lib/db";
import { getStorage } from "../src/server/storage";
import { checkStoredFiles, copyFilesToStorage } from "../src/server/services/copy-files";

// Copies photos and CVs from the database to file storage and compares every copy. The database keeps its own.
// npm run files:move -w @baito/web             copies what is not copied yet, then checks everything
// npm run files:move -w @baito/web -- --check  only checks
// Ends with an error when anything is missing or different. Steps and settings: docs/files.md

async function main() {
  // Without a store, one clear message instead of one per file
  getStorage();
  if (!process.argv.includes("--check")) {
    const { copied, problems } = await copyFilesToStorage(console.log);
    console.log(`Copied: ${copied}. Failed: ${problems.length}`);
    for (const problem of problems) console.error(problem);
  }
  const { checked, notCopied, problems } = await checkStoredFiles();
  console.log(`Checked in storage: ${checked}. Wrong: ${problems.length}. Still only in the database: ${notCopied}`);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0 || notCopied > 0) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
