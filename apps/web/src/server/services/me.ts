import "server-only";
import { meSchema, type Me } from "@baito/contracts";
import { db } from "@/lib/db";
import { getUnseenOfferCount } from "@/lib/job-offer-queries";
import { bakuDate } from "@/lib/job-expiry";
import { appUrl } from "@/lib/notification-email";

const image = (id: string) => ({ id, url: `${appUrl()}/api/images/${id}` });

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
    avatar: avatarId ? image(avatarId) : null,
    socialLinks: { instagram, facebook, tiktok, whatsapp, telegram },
    resume: seeker && resume ? { ...resume, createdAt: resume.createdAt.toISOString() } : null,
    workerProfile:
      seeker && profile
        ? {
            ...profile,
            place: { district: profile.district, locationId: profile.locationId, name: profile.location?.name ?? null },
            availableFrom: profile.availableFrom && bakuDate(profile.availableFrom),
            expectedPay: { amount: profile.expectedPay, period: profile.expectedPayPeriod },
            portfolio: profile.portfolio.map(({ id }) => image(id)),
            updatedAt: profile.updatedAt.toISOString(),
          }
        : null,
    unreadNotifications,
    unseenOffers,
    createdAt: createdAt.toISOString(),
  });
}
