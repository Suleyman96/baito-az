"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth/session";
import { parseOffer, parseReply, type OfferErrorKey } from "@/lib/job-offers";
import { notifyOffer, notifyOfferCancelled, notifyOfferReply } from "@/lib/notify";
import * as offers from "@/server/services/offers";

export type OfferFormState = {
  errors: Partial<Record<string, OfferErrorKey>>;
  values: Record<string, string>;
  sent?: boolean;
} | undefined;

const text = (formData: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));

/** An employer's offer to the job seeker `workerId`. Who may send what to whom is decided in the service. */
export async function sendJobOffer(workerId: string, _prev: OfferFormState, formData: FormData): Promise<OfferFormState> {
  const values = text(formData, ["message", "jobId"]);
  const user = await getCurrentUser();
  if (!user) return { errors: { form: "loginRequired" }, values };
  const notAllowed = offers.senderProblem(user, workerId);
  if (notAllowed) return { errors: notAllowed.fields ?? {}, values };

  const parsed = parseOffer(values);
  if (!parsed.success) return { errors: parsed.errors, values };
  const result = await offers.sendOffer(user, workerId, parsed.data);
  if (!result.ok) return { errors: result.fields ?? {}, values };
  const { id } = result.data;
  after(() => notifyOffer(id));
  refresh();
  return { errors: {}, values: {}, sent: true };
}

/** The job seeker accepts or declines an offer they received, with an optional answer. */
export async function respondToOffer(offerId: string, _prev: OfferFormState, formData: FormData): Promise<OfferFormState> {
  const lang = String(formData.get("lang") ?? "");
  const values = text(formData, ["decision", "reply"]);
  const user = await getCurrentUser();
  if (!user) redirect(`/${hasLocale(lang) ? lang : defaultLocale}/login`);

  const parsed = parseReply(values);
  if (!parsed.success) return { errors: parsed.errors, values };

  const result = await offers.replyToOffer(user, offerId, parsed.data);
  if (!result.ok) return { errors: result.fields ?? {}, values };
  after(() => notifyOfferReply(offerId));
  refresh();
  return { errors: {}, values: {}, sent: true };
}

/** Either side calls off an accepted offer. When that is no longer possible, the page just shows the offer as it is now. */
export async function cancelJobOffer(formData: FormData) {
  const lang = String(formData.get("lang") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect(`/${hasLocale(lang) ? lang : defaultLocale}/login`);
  const offerId = String(formData.get("id") ?? "");
  const result = await offers.cancelOffer(user, offerId);
  if (result.ok) after(() => notifyOfferCancelled(offerId));
  refresh();
}
