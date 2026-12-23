import { prisma } from "../prisma";

/** Creates the tables and fills them with the demo data, replacing whatever was there. */
export default function globalSetup() {
  prisma("migrate", "deploy");
  prisma("db", "seed");
}
