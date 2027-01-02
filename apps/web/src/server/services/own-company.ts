import "server-only";
import type { MyCompany } from "@baito/contracts";
import { Prisma } from "@/generated/prisma/client";
import { companyNameKey } from "@/lib/company-name";
import { db } from "@/lib/db";
import { storedPoint, type Point } from "@/lib/geo";
import { parseSocialLinks, LINK_KINDS, type SocialLinks } from "@/lib/social-links";
import { updateJobPositions } from "./job-positions";
import { companySelect, toCompany } from "./job-view";
import { fail, failForm, ok, type Result, type Viewer } from "./result";

// What an employer tells about their company or, as a private person, about themselves

/** Already checked and cleaned. null: none, or removed */
export type CompanyChange = {
  /** null: a private person */
  companyName: string | null;
  description: string | null;
  phone: string | null;
  address: string | null;
  point: Point | null;
  /** They belong to the account, so the company page shows its owner's links. A link that is left out stays as it is */
  links: Partial<SocialLinks>;
};

/** Saves the details of the viewer's company, and moves the jobs that are at its point. */
export async function saveCompany(viewer: Pick<Viewer, "id" | "name">, { companyName, description, phone, address, point, links }: CompanyChange): Promise<Result<null, "companyNameTaken">> {
  const taken = fail("CONFLICT", { companyName: "companyNameTaken" });
  // Another company already registered under this name (case and spaces ignored)
  const nameKey = companyName ? companyNameKey(companyName) : null;
  if (nameKey && (await db.company.findFirst({ where: { nameKey, ownerId: { not: viewer.id } }, select: { id: true } }))) return taken;

  try {
    await db.$transaction(async (tx) => {
      const [company] = await tx.company.updateManyAndReturn({
        where: { ownerId: viewer.id },
        select: { id: true },
        data: {
          // Private persons post under their own name
          name: companyName ?? viewer.name,
          nameKey,
          description,
          phone,
          address,
          ...(point ? storedPoint(point, nameKey === null) : { latitude: null, longitude: null }),
        },
      });
      // None for an account that is not an employer
      if (company) await updateJobPositions(tx, company.id);
    });
  } catch (e) {
    // Unique constraint: another company took this name between the check above and this save
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return taken;
    throw e;
  }
  await db.user.update({ where: { id: viewer.id }, data: links });
  return ok(null);
}

/** GET /me/company */
export async function getOwnCompany({ id }: Pick<Viewer, "id">): Promise<Result<MyCompany>> {
  const company = await db.company.findUnique({ where: { ownerId: id }, select: { ...companySelect, description: true, phone: true, address: true, latitude: true, longitude: true } });
  if (!company) return fail("NOT_FOUND");
  const { description, phone, address, latitude, longitude } = company;
  return ok({
    ...toCompany(company),
    companyName: company.nameKey === null ? null : company.name,
    description,
    phone,
    address,
    position: latitude !== null && longitude !== null ? { latitude, longitude } : null,
  });
}

type TypedLinks = Partial<Record<(typeof LINK_KINDS)[number], string | null>>;

/** PUT /me/company: the same, with the links as they were typed. */
export async function updateOwnCompany(viewer: Pick<Viewer, "id" | "name" | "role">, { socialLinks, position, ...change }: Omit<CompanyChange, "links" | "point"> & { position: Point | null; socialLinks: TypedLinks }): Promise<Result<MyCompany>> {
  if (viewer.role !== "EMPLOYER") return failForm("FORBIDDEN", "employersOnly");
  const sent = LINK_KINDS.filter((kind) => socialLinks[kind] !== undefined);
  const links = parseSocialLinks(Object.fromEntries(sent.map((kind) => [kind, socialLinks[kind] ?? ""])), sent);
  if (!links.success) return fail("VALIDATION", links.errors);
  const saved = await saveCompany(viewer, { ...change, point: position, links: links.data });
  return saved.ok ? getOwnCompany(viewer) : saved;
}
