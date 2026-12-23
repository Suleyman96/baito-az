import { prisma } from "../prisma";

/** Brings the tables up to date. The tests make their own rows, so no demo data is needed. */
export default function setup() {
  prisma("migrate", "deploy");
}
