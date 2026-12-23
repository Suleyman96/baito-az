import "server-only";
import { meSchema, type Me } from "@baito/contracts";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getUnseenOfferCount } from "@/lib/job-offer-queries";
import { bakuDate } from "@/lib/job-expiry";
import { SOCIAL_KINDS, parseSocialLinks, type SocialKind } from "@/lib/social-links";
import { apiImage } from "./job-view";
import { fail, ok, type Result, type Viewer } from "./result";

/** A user's own account as the API shows it. */
export async function getMe(userId: string): Promise<Me> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true, role: true, name: true, email: true, phone: true, avatarId: true, createdAt: true,
      instagram: true, facebook: true, tiktok: true, whatsapp: true, telegram: true,
      resume: { select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true } },
      workerProfile: { include: { location: { select: { name: true } }, portfolio: { select: { id: true }, orderBy: { position: "asc" } } } },
    },
  });
  const [unreadNotifications, unseenOffers] = await Promise.all([
    db.notification.count({ where: { userId, readAt: null } }),
    getUnseenOfferCount(userId, user.role),
  ]);

  const { avatarId, resume, workerProfile: profile, instagram, facebook, tiktok, whatsapp, telegram, createdAt, ...account } = user;
  const seeker = user.role === "SEEKER";
  // Parsed because some columns are plain text where the contract has a fixed list; it also drops what it does not name
  return meSchema.parse({
    ...account,
    avatar: avatarId ? apiImage(avatarId) : null,
    socialLinks: { instagram, facebook, tiktok, whatsapp, telegram },
    resume: seeker && resume ? { ...resume, createdAt: resume.createdAt.toISOString() } : null,
    workerProfile:
      seeker && profile
        ? {
            ...profile,
            place: { district: profile.district, locationId: profile.locationId, name: profile.location?.name ?? null },
            availableFrom: profile.availableFrom && bakuDate(profile.availableFrom),
            expectedPay: { amount: profile.expectedPay, period: profile.expectedPayPeriod },
            portfolio: profile.portfolio.map(({ id }) => apiImage(id)),
            updatedAt: profile.updatedAt.toISOString(),
          }
        : null,
    unreadNotifications,
    unseenOffers,
    createdAt: createdAt.toISOString(),
  });
}

/** Already checked and normalized. A field that is left out stays as it is; null clears a contact or link */
export type AccountChange = {
  name?: string;
  email?: string | null;
  phone?: string | null;
  /** As typed: a username or a link */
  socialLinks?: Partial<Record<SocialKind, string | null>>;
};

/** Changes the viewer's own account. An email or a phone always stays, or nobody could log in. */
export async function updateAccount(
  viewer: Pick<Viewer, "id">,
  { name, email, phone, socialLinks = {} }: AccountChange,
): Promise<Result<null, "contactRequired" | "emailTaken" | "phoneTaken" | "socialInvalid">> {
  const social = parseSocialLinks(Object.fromEntries(SOCIAL_KINDS.map((kind) => [kind, socialLinks[kind] ?? ""])));
  if (!social.success) return fail("VALIDATION", social.errors);
  const links = Object.fromEntries(SOCIAL_KINDS.filter((kind) => socialLinks[kind] !== undefined).map((kind) => [kind, social.data[kind]]));

  const contactRequired = fail("VALIDATION", { email: "contactRequired" });
  if (email === null && phone === null) return contactRequired;
  // In the condition of the update itself, so two changes at once cannot remove one contact each
  const otherContactStays = {
    ...(email === null && phone === undefined ? { phone: { not: null } } : {}),
    ...(phone === null && email === undefined ? { email: { not: null } } : {}),
  };
  try {
    const { count } = await db.user.updateMany({ where: { id: viewer.id, ...otherContactStays }, data: { name, email, phone, ...links } });
    return count > 0 ? ok(null) : contactRequired;
  } catch (e) {
    // Unique constraint: another account already uses this email or phone
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return JSON.stringify(e.meta ?? {}).includes("phone") ? fail("CONFLICT", { phone: "phoneTaken" }) : fail("CONFLICT", { email: "emailTaken" });
    }
    throw e;
  }
}
