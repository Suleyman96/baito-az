import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";

// Reuse a single client in development to avoid exhausting connections on hot reload
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// pg checks the server's certificate with "require" too, but writes a warning about it for every new server
const databaseUrl = () => process.env.DATABASE_URL?.replace(/\bsslmode=require\b/, "sslmode=verify-full");

function createClient() {
  const pool = new Pool({ connectionString: databaseUrl() });
  // Vercel pauses idle servers: this closes their unused connections first. It does nothing elsewhere
  attachDatabasePool(pool);
  return new PrismaClient({ adapter: new PrismaPg(pool, { disposeExternalPool: true }) });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
