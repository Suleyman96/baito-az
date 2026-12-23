import "server-only";
import type { ReceivedReview } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { apiImage } from "./job-view";

// How the API shows a person in a review or an offer: never their contact details

export const personSelect = { id: true, name: true, role: true, avatarId: true, deletedAt: true, company: { select: { id: true, name: true } } } as const satisfies Prisma.UserSelect;
type PersonRow = Prisma.UserGetPayload<{ select: typeof personSelect }>;

export const toPerson = ({ id, name, role, avatarId, deletedAt, company }: PersonRow) => ({
  id,
  name,
  role,
  avatar: avatarId ? apiImage(avatarId) : null,
  // A private person's company has their own name, which goes when they delete their account
  company: deletedAt ? null : company,
});

const reviewSelect = { id: true, rating: true, comment: true, createdAt: true, job: { select: { title: true } } } as const satisfies Prisma.ReviewSelect;
export const receivedReviewSelect = { ...reviewSelect, author: { select: personSelect } } as const satisfies Prisma.ReviewSelect;
export const writtenReviewSelect = { ...reviewSelect, subject: { select: personSelect } } as const satisfies Prisma.ReviewSelect;

const toReview = ({ id, rating, comment, createdAt, job }: Prisma.ReviewGetPayload<{ select: typeof reviewSelect }>) => ({
  id,
  rating,
  comment,
  createdAt: createdAt.toISOString(),
  jobTitle: job.title,
});
export const toReceivedReview = (row: Prisma.ReviewGetPayload<{ select: typeof receivedReviewSelect }>): ReceivedReview => ({ ...toReview(row), author: toPerson(row.author) });
export const toWrittenReview = (row: Prisma.ReviewGetPayload<{ select: typeof writtenReviewSelect }>) => ({ ...toReview(row), subject: toPerson(row.subject) });
