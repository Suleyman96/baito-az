import "server-only";
import { db } from "@/lib/db";
import { checkLimits } from "./rate-limit";
import type { Failure, Viewer } from "./result";

/**
 * To be asked before a new email or phone is saved: the answer "already taken" tells which ones are registered, so
 * trying many is limited, as at sign-up. Saving the same contacts again and removing one are not counted.
 */
export async function checkContactChange({ id }: Pick<Viewer, "id">, next: { email?: string | null; phone?: string | null }): Promise<Failure<"tooManyRequests"> | null> {
  if (!next.email && !next.phone) return null;
  const now = await db.user.findUniqueOrThrow({ where: { id }, select: { email: true, phone: true } });
  const changed = (["email", "phone"] as const).filter((contact) => next[contact] && next[contact] !== now[contact]);
  return checkLimits(changed.map(() => ["contactChange", id]), "tooManyRequests");
}
