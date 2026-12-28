import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

// An account has a contact number, always from Azerbaijan, and may have another number for WhatsApp. Either finds it

export const byNumber = (number: string) => ({ OR: [{ phone: number }, { whatsappPhone: number }] }) satisfies Prisma.UserWhereInput;

/** Does an account other than `exceptId` have this number, as either of the two? */
export async function numberTaken(number: string | null | undefined, exceptId?: string): Promise<boolean> {
  if (!number) return false;
  return !!(await db.user.findFirst({ where: { ...byNumber(number), id: { not: exceptId } }, select: { id: true } }));
}

type Numbers = { phone: string | null; phoneVerifiedAt: Date | null; whatsappPhone: string | null; whatsappVerifiedAt: Date | null };
export const numbersSelect = { phone: true, phoneVerifiedAt: true, whatsappPhone: true, whatsappVerifiedAt: true } as const satisfies Prisma.UserSelect;

/** The number an account is confirmed with: the one for WhatsApp, or else the contact number */
export const codeNumber = (user: Numbers) =>
  user.whatsappPhone ? { number: user.whatsappPhone, confirmed: !!user.whatsappVerifiedAt } : { number: user.phone, confirmed: !!user.phoneVerifiedAt };
