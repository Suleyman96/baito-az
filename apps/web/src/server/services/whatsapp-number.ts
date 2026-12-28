import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { approveContactChange, dropResetLinks, type ContactChangeKey } from "./contact-change";
import { numberTaken } from "./numbers";
import { fail, ok, type Result, type Viewer } from "./result";

export type WhatsAppNumberChange = {
  /** With "+" and the country code; null: none, or the same as the contact number */
  number: string | null;
  /** Shown to everyone on the public profile or company page */
  shown: boolean;
  currentPassword?: string;
};

/**
 * Saves the viewer's WhatsApp number, of any country, and whether others see it. The number can be used to log in
 * and to reset the password, so a new one needs the current password, like a new email. Showing or hiding it does not.
 */
export async function saveWhatsAppNumber(
  viewer: Pick<Viewer, "id">,
  { number, shown, currentPassword }: WhatsAppNumberChange,
): Promise<Result<null, "phoneTaken" | "contactRequired" | ContactChangeKey>> {
  const { phone, email } = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { phone: true, email: true } });
  // The contact number already gets codes, so it is not kept a second time
  const whatsappPhone = number === phone ? null : number;
  if (!whatsappPhone && !phone && !email) return fail("VALIDATION", { whatsappNumber: "contactRequired" });
  const approved = await approveContactChange(viewer, { whatsappPhone }, currentPassword);
  if (!approved.ok) return approved;
  const { contacts } = approved.data;
  const taken = fail("CONFLICT", { whatsappNumber: "phoneTaken" });
  if (await numberTaken(contacts.whatsappPhone, viewer.id)) return taken;

  try {
    const saved = await db.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        // In the condition of the update itself: the last way to log in stays, also when two changes come at once
        where: { id: viewer.id, ...(contacts.whatsappPhone === null ? { OR: [{ phone: { not: null } }, { email: { not: null } }] } : {}) },
        data: {
          ...contacts,
          ...(contacts.whatsappPhone !== undefined ? { whatsappVerifiedAt: null } : {}),
          // The public link keeps the digits only
          whatsapp: shown && number ? number.slice(1) : null,
        },
      });
      if (count > 0) await dropResetLinks(tx, viewer, contacts);
      return count > 0;
    });
    return saved ? ok(null) : fail("VALIDATION", { whatsappNumber: "contactRequired" });
  } catch (e) {
    // Unique constraint: another account took this number meanwhile
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return taken;
    throw e;
  }
}
