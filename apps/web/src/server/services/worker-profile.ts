import "server-only";
import { MAX_PORTFOLIO_IMAGES, type workerProfileBodySchema } from "@baito/contracts";
import type { z } from "zod";
import { isProfession, isSkill } from "@/config/professions";
import { isDistrict } from "@/config/site";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { parseSocialLinks, type SocialKind, type SocialLinks } from "@/lib/social-links";
import { inWeekOrder, weekParts, type WeekdayValue, type WorkerProfileData } from "@/lib/worker-profile";
import { approveContactChange, dropResetLinks, type ContactChangeKey } from "./contact-change";
import { numberTaken } from "./numbers";
import { fail, failForm, type Failure, type Result, type Viewer } from "./result";
import { withUploads } from "./uploads";

type Person = Pick<Viewer, "id" | "role">;

export type WorkerProfileChange = Omit<WorkerProfileData, "availableWeekdays" | "availableWeekends"> & {
  /** Belongs to the account, shown on the profile */
  /** The ones left out stay as they are */
  socialLinks: Partial<SocialLinks>;
  /** Which days: exactly these, or decided from the saved ones (the website asks only for weekdays and weekends) */
  days: WeekdayValue[] | ((saved: WeekdayValue[]) => WeekdayValue[]);
  /** Which of the saved work photos stay */
  keepImage: (id: string) => boolean;
  /** New work photos: completed uploads with purpose PORTFOLIO */
  uploadIds: string[];
  /** Needed when the phone is not the account's */
  currentPassword?: string;
};

type ProfileKey = "seekersOnly" | ContactChangeKey | "phoneTaken" | "locationInvalid" | "imagesTooMany" | "uploadInvalid";

/** The town or village of a profile must belong to its district. */
export async function checkPlace({ district, locationId }: { district: string; locationId: number | null }): Promise<Failure<"locationInvalid"> | null> {
  if (!locationId) return null;
  const location = await db.location.findFirst({ where: { id: locationId, district: { slug: district } }, select: { id: true } });
  return location ? null : fail("VALIDATION", { locationId: "locationInvalid" });
}

/** Ends the transaction, so the uploads stay usable */
class Refused extends Error {
  constructor(readonly failure: Failure<ProfileKey>) {
    super("Refused");
  }
}

/**
 * Saves the job seeker's own work profile, and the name, phone and links of their account with it. Makes the profile
 * the first time. The caller runs deleteQueuedFiles() after its answer, for the photos that were removed.
 */
export async function saveWorkerProfile(viewer: Person, change: WorkerProfileChange): Promise<Result<null, ProfileKey>> {
  if (viewer.role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");
  const { name, phone, socialLinks, days, keepImage, uploadIds, currentPassword, ...profile } = change;
  const wrongPlace = await checkPlace(profile);
  if (wrongPlace) return wrongPlace;
  const approved = await approveContactChange(viewer, { phone }, currentPassword);
  if (!approved.ok) return approved;
  const { contacts } = approved.data;
  if (await numberTaken(contacts.phone, viewer.id)) return fail("CONFLICT", { phone: "phoneTaken" });

  try {
    return await withUploads(viewer, "PORTFOLIO", uploadIds, async (tx, files) => {
      // Held until the end: two saves at once would each count only their own photos
      const [account] = await tx.$queryRaw<{ deleted: boolean }[]>`SELECT "deletedAt" IS NOT NULL AS deleted FROM "User" WHERE "id" = ${viewer.id} FOR UPDATE`;
      if (!account || account.deleted) throw new Refused(fail("UNAUTHENTICATED"));
      const saved = await tx.workerProfile.findUnique({
        where: { userId: viewer.id },
        select: { availableDays: true, portfolio: { select: { id: true, position: true }, orderBy: { position: "asc" } } },
      });
      const images = saved?.portfolio ?? [];
      const removed = images.filter(({ id }) => !keepImage(id)).map(({ id }) => id);
      if (images.length - removed.length + files.length > MAX_PORTFOLIO_IMAGES) throw new Refused(fail("VALIDATION", { portfolioUploadIds: "imagesTooMany" }));

      const next = (images.at(-1)?.position ?? -1) + 1;
      const added = files.map(({ storageKey, mimeType, size }, i) => ({ storageKey, mimeType, size, position: next + i }));
      const availableDays = inWeekOrder(typeof days === "function" ? days(saved?.availableDays ?? []) : days);
      const data = { ...profile, availableDays, ...weekParts(availableDays) };
      await tx.user.update({ where: { id: viewer.id }, data: { name, ...contacts, ...socialLinks } });
      await dropResetLinks(tx, viewer, contacts);
      await tx.workerProfile.upsert({
        where: { userId: viewer.id },
        create: { ...data, userId: viewer.id, portfolio: { create: added } },
        update: { ...data, portfolio: { deleteMany: { id: { in: removed } }, create: added } },
      });
      return null;
    });
  } catch (e) {
    if (e instanceof Refused) return e.failure;
    // Another account already uses this number
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return fail("CONFLICT", { phone: "phoneTaken" });
    throw e;
  }
}

type ProfileBody = z.output<typeof workerProfileBodySchema>;

/** PUT /me/worker-profile: the contract's body, in which codes that this server does not know are dropped. */
export async function replaceWorkerProfile(
  viewer: Person,
  { socialLinks, expectedPay, availableFrom, availableDays, portfolioImageIds, portfolioUploadIds, phone, ...body }: ProfileBody,
): Promise<Result<null, ProfileKey | "professionRequired" | "districtRequired" | "phoneRequired" | "socialInvalid">> {
  if (!isProfession(body.primaryProfession)) return fail("VALIDATION", { primaryProfession: "professionRequired" });
  const { district } = body;
  if (!isDistrict(district)) return fail("VALIDATION", { district: "districtRequired" });
  if (!phone) return fail("VALIDATION", { phone: "phoneRequired" });
  const social = parseSocialLinks(Object.fromEntries(Object.entries(socialLinks).map(([kind, value]) => [kind as SocialKind, value ?? ""])));
  if (!social.success) return fail("VALIDATION", social.errors);

  return saveWorkerProfile(viewer, {
    ...body,
    district,
    phone,
    socialLinks: social.data,
    additionalProfessions: body.additionalProfessions.filter(isProfession),
    skills: body.skills.filter(isSkill),
    preferredDistricts: body.preferredDistricts.filter(isDistrict),
    availableFrom: availableFrom ? new Date(`${availableFrom}T00:00:00+04:00`) : null,
    expectedPay: expectedPay.amount,
    expectedPayPeriod: expectedPay.period,
    days: availableDays,
    keepImage: (id) => portfolioImageIds.includes(id),
    uploadIds: portfolioUploadIds,
  });
}
