import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { assertOnlyDemoAccounts } from "../../prisma/seed-guard";
import { addCategories, adminEmail, assertNoDemoAccounts, createFirstAdmin, hasAdmin } from "../../scripts/first-setup";
import { site } from "@/config/site";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

const PASSWORD = "first-admin-pass-1";
const UNDO = new Error("undo");

/** Runs a test on a database without accounts, and undoes everything afterwards. */
async function withoutAccounts(test: (tx: Prisma.TransactionClient) => Promise<void>) {
  await db
    .$transaction(async (tx) => {
      await tx.job.deleteMany();
      await tx.company.deleteMany();
      await tx.user.deleteMany();
      await test(tx);
      throw UNDO;
    }, { timeout: 20_000 })
    .catch((error: unknown) => {
      if (error !== UNDO) throw error;
    });
}

const person = (email: string | null) => ({ data: { email, name: "Test Person", passwordHash: "-" } });

describe("the first setup of a real site", () => {
  it("adds the missing categories once", () =>
    withoutAccounts(async (tx) => {
      await tx.category.deleteMany();
      await tx.category.create({ data: { slug: "other" } });
      expect(await addCategories(tx)).toBe(site.categories.length - 1);
      expect(await addCategories(tx)).toBe(0);
      expect(await tx.category.count()).toBe(site.categories.length);
    }));

  it("creates one admin, who can log in with the password", () =>
    withoutAccounts(async (tx) => {
      expect(await hasAdmin(tx)).toBe(false);
      await createFirstAdmin(tx, "owner@example.com", PASSWORD);
      const admin = await tx.user.findUniqueOrThrow({ where: { email: "owner@example.com" } });
      expect(admin.role).toBe("ADMIN");
      expect(await bcrypt.compare(PASSWORD, admin.passwordHash)).toBe(true);
      await expect(createFirstAdmin(tx, "second@example.com", PASSWORD)).rejects.toThrow("already has an admin");
      expect(await tx.user.count()).toBe(1);
    }));

  it("does not turn an existing account into an admin", () =>
    withoutAccounts(async (tx) => {
      await tx.user.create(person("owner@example.com"));
      await expect(createFirstAdmin(tx, "owner@example.com", PASSWORD)).rejects.toThrow("already has an account");
      expect(await hasAdmin(tx)).toBe(false);
    }));

  it("refuses a weak password and a wrong email", async () => {
    await expect(createFirstAdmin(db, `${randomUUID()}@example.com`, "short1")).rejects.toThrow("at least 12 characters");
    expect(() => adminEmail(undefined)).toThrow("ADMIN_EMAIL");
    expect(() => adminEmail("owner")).toThrow("ADMIN_EMAIL");
    expect(adminEmail(" Owner@Example.com ")).toBe("owner@example.com");
  });

  it("refuses a database with demo accounts", () =>
    withoutAccounts(async (tx) => {
      await assertNoDemoAccounts(tx);
      await tx.user.create(person("admin@baito.test"));
      await expect(assertNoDemoAccounts(tx)).rejects.toThrow("demo accounts");
    }));
});

describe("the demo data for a test site", () => {
  it.each([["another email", "someone@example.com"], ["a similar email", "admin@baito.test.example.com"], ["no email", null]])("is refused when an account has %s", (_, email) =>
    withoutAccounts(async (tx) => {
      await tx.user.create(person("admin@baito.test"));
      await assertOnlyDemoAccounts(tx);
      await tx.user.create(person(email));
      await expect(assertOnlyDemoAccounts(tx)).rejects.toThrow("not demo accounts");
    }));
});
