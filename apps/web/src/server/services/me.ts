import "server-only";
import { meSchema, type Me } from "@baito/contracts";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getUnseenApplicationCount } from "@/lib/application-queries";
import { getUnseenOfferCount } from "@/lib/job-offer-queries";
import { getUnseenReviewCount } from "@/lib/job-review-queries";
import { SOCIAL_KINDS, parseSocialLinks, type SocialKind } from "@/lib/social-links";
import { approveContactChange, dropResetLinks, type ContactChangeKey, type EmailNotice } from "./contact-change";
import { apiImage, companySelect, toCompany } from "./job-view";
import { countUnreadChats } from "./messages";
import { codeNumber, numbersSelect, numberTaken } from "./numbers";
import { profileShape } from "./profile-view";
import { fail, ok, type Result, type Viewer } from "./result";

/** A user's own account as the API shows it. */
export async function getMe(userId: string): Promise<Me> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true, role: true, name: true, email: true, avatarId: true, createdAt: true, ...numbersSelect,
      instagram: true, facebook: true, tiktok: true, whatsapp: true, telegram: true,
      company: { select: companySelect },
      resume: { select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true } },
      workerProfile: { include: { location: { select: { name: true } }, portfolio: { select: { id: true }, orderBy: { position: "asc" } } } },
    },
  });
  const employer = user.role === "EMPLOYER";
  const [unreadNotifications, unseenOffers, unreadChats, newApplications, newJobDecisions] = await Promise.all([
    db.notification.count({ where: { userId, readAt: null } }),
    getUnseenOfferCount(userId, user.role),
    countUnreadChats(user),
    employer ? getUnseenApplicationCount(userId) : 0,
    employer ? getUnseenReviewCount(userId) : 0,
  ]);

  const { avatarId, company, resume, workerProfile: profile, instagram, facebook, tiktok, whatsapp, telegram, createdAt, ...account } = user;
  const { number, confirmed } = codeNumber(user);
  const seeker = user.role === "SEEKER";
  // Parsed because some columns are plain text where the contract has a fixed list; it also drops what it does not name
  return meSchema.parse({
    ...account,
    codeNumber: number ? { number, confirmed } : null,
    avatar: avatarId ? apiImage(avatarId) : null,
    socialLinks: { instagram, facebook, tiktok, whatsapp, telegram },
    resume: seeker && resume ? { ...resume, createdAt: resume.createdAt.toISOString() } : null,
    workerProfile:
      seeker && profile
        ? {
            ...profile,
            ...profileShape(profile),
            updatedAt: profile.updatedAt.toISOString(),
          }
        : null,
    unreadNotifications,
    unseenOffers,
    unreadChats,
    company: employer && company ? toCompany(company) : null,
    newApplications,
    newJobDecisions,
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
  /** Needed when the email or phone really changes */
  currentPassword?: string;
};

/**
 * Changes the viewer's own account. An email, a phone or a WhatsApp number always stays, or nobody could log in. When the email changed,
 * the caller runs sendEmailChangedNotice(notice) after its answer.
 */
export async function updateAccount(
  viewer: Pick<Viewer, "id">,
  { name, email, phone, socialLinks = {}, currentPassword }: AccountChange,
): Promise<Result<{ notice: EmailNotice | null }, "contactRequired" | "emailTaken" | "phoneTaken" | "socialInvalid" | ContactChangeKey>> {
  const social = parseSocialLinks(Object.fromEntries(SOCIAL_KINDS.map((kind) => [kind, socialLinks[kind] ?? ""])));
  if (!social.success) return fail("VALIDATION", social.errors);
  const links = Object.fromEntries(SOCIAL_KINDS.filter((kind) => socialLinks[kind] !== undefined).map((kind) => [kind, social.data[kind]]));

  const contactRequired = fail("VALIDATION", { email: "contactRequired" });
  // Said before the password is asked for
  if (email === null && phone === null && !(await db.user.findFirst({ where: { id: viewer.id, whatsappPhone: { not: null } }, select: { id: true } }))) return contactRequired;
  const approved = await approveContactChange(viewer, { email, phone }, currentPassword);
  if (!approved.ok) return approved;
  const { contacts, notice } = approved.data;
  if (await numberTaken(contacts.phone, viewer.id)) return fail("CONFLICT", { phone: "phoneTaken" });
  // In the condition of the update itself, so two changes at once cannot remove one contact each
  const removes = contacts.email === null || contacts.phone === null;
  const otherContactStays =
    removes && !contacts.email && !contacts.phone
      ? {
          OR: [
            { whatsappPhone: { not: null } },
            ...(contacts.email === undefined ? [{ email: { not: null } }] : []),
            ...(contacts.phone === undefined ? [{ phone: { not: null } }] : []),
          ],
        }
      : {};
  try {
    const saved = await db.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({ where: { id: viewer.id, ...otherContactStays }, data: { name, ...contacts, ...(contacts.phone !== undefined ? { phoneVerifiedAt: null } : {}), ...links } });
      if (count > 0) await dropResetLinks(tx, viewer, contacts);
      return count > 0;
    });
    return saved ? ok({ notice }) : contactRequired;
  } catch (e) {
    // Unique constraint: another account already uses this email or phone
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return JSON.stringify(e.meta ?? {}).includes("phone") ? fail("CONFLICT", { phone: "phoneTaken" }) : fail("CONFLICT", { email: "emailTaken" });
    }
    throw e;
  }
}
