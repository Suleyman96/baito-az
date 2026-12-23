"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth/session";
import { reviewSchema, type ReviewErrorKey } from "@/lib/reviews";
import * as reviews from "@/server/services/reviews";

export type ReviewFormState = { error?: ReviewErrorKey; saved?: boolean; values?: { rating: string; comment: string } } | undefined;

/**
 * The logged-in user reviews `subjectId` for a completed job. The author always comes from the
 * session; eligibility and "one review per job and person" are checked in the service and in the database.
 */
export async function submitReview(jobId: string, subjectId: string, _prev: ReviewFormState, formData: FormData): Promise<ReviewFormState> {
  const lang = String(formData.get("lang") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect(`/${hasLocale(lang) ? lang : defaultLocale}/login`);

  const values = { rating: String(formData.get("rating") ?? ""), comment: String(formData.get("comment") ?? "") };
  const parsed = reviewSchema.safeParse(values);
  // Someone who may not review is told that first, whatever they typed
  const result = parsed.success ? await reviews.createReview(user, { jobId, subjectId, ...parsed.data }) : await reviews.checkReview(user, jobId, subjectId);
  if (!result.ok) {
    const error = result.fields?.form;
    return error === "alreadyReviewed" ? { error } : { error, values };
  }
  if (!parsed.success) return { error: parsed.error.issues[0].message as ReviewErrorKey, values };
  refresh();
  return { saved: true };
}
