import "dotenv/config";
import { db } from "../src/lib/db";
import { ask } from "./ask";
import { databaseTarget } from "./database-target";
import { addCategories, adminEmail, assertNoDemoAccounts, checkAdminPassword, createFirstAdmin, hasAdmin } from "./first-setup";

// Prepares a new site's database after the migrations: categories and the first admin (docs/deploy.md).
// ADMIN_EMAIL=... npm run db:setup
// Asks for the admin's password without showing it, so it is never in a file or in the shell's history.

async function main() {
  const target = databaseTarget(process.env.DATABASE_URL);
  const email = adminEmail(process.env.ADMIN_EMAIL);
  if (!process.stdin.isTTY) throw new Error("Run this in a terminal: it asks questions.");

  console.log(`Database: ${target.name}`);
  if ((await ask("Type the database's name (the part after the /) to go on: ")).trim() !== target.database) throw new Error("Not the same name. Nothing was changed.");

  await assertNoDemoAccounts(db);
  console.log(`Categories added: ${await addCategories(db)}`);
  if (await hasAdmin(db)) return console.log("The site already has an admin. Nothing else to do.");

  const password = await ask("Password for the first admin: ", { hidden: true });
  checkAdminPassword(password);
  if ((await ask("The same password again: ", { hidden: true })) !== password) throw new Error("The passwords are different. No admin was created.");
  await createFirstAdmin(db, email, password);
  console.log(`Admin created: ${email}`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
