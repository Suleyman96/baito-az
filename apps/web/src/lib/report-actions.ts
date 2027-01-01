"use server";

import { reportBodySchema, type ReportTarget } from "@baito/contracts";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth/session";
import { notifyAdmins } from "@/lib/notify-admins";
import * as reports from "@/server/services/reports";

export type ReportErrorKey = "loginRequired" | "reasonRequired" | "textTooLong" | "notAvailable" | "ownContent" | "tooManyRequests";
export type ReportFormState = { errors: Partial<Record<"form" | "reason" | "details", ReportErrorKey>>; values: Record<string, string>; sent?: boolean } | undefined;

/** The logged-in user reports a job, person, review or offer. Fields: reason, details. Sending it again also answers `sent`. */
export async function sendReport(targetType: ReportTarget, targetId: string, _prev: ReportFormState, formData: FormData): Promise<ReportFormState> {
  const values = { reason: String(formData.get("reason") ?? ""), details: String(formData.get("details") ?? "") };
  const user = await getCurrentUser();
  if (!user) return { errors: { form: "loginRequired" }, values };

  const parsed = reportBodySchema.safeParse({ targetType, targetId, ...values });
  if (!parsed.success) {
    const wrong = new Set(parsed.error.issues.map(({ path }) => path[0]));
    if (wrong.has("targetType") || wrong.has("targetId")) return { errors: { form: "notAvailable" }, values };
    return { errors: { ...(wrong.has("reason") && { reason: "reasonRequired" }), ...(wrong.has("details") && { details: "textTooLong" }) }, values };
  }
  const result = await reports.createReport(user, parsed.data);
  if (result.ok) {
    after(notifyAdmins);
    return { errors: {}, values: {}, sent: true };
  }
  const form = result.code === "RATE_LIMITED" ? "tooManyRequests" : result.code === "NOT_FOUND" ? "notAvailable" : "ownContent";
  return { errors: { form }, values };
}

/** Reports the other person of a conversation. The same form as sendReport. */
export async function sendChatReport(partnerId: string, formData: FormData): Promise<ReportFormState> {
  const values = { reason: String(formData.get("reason") ?? ""), details: String(formData.get("details") ?? "") };
  const user = await getCurrentUser();
  if (!user) return { errors: { form: "loginRequired" }, values };
  const parsed = reportBodySchema.safeParse({ targetType: "USER", targetId: partnerId, ...values });
  if (!parsed.success) {
    const wrong = new Set(parsed.error.issues.map(({ path }) => path[0]));
    if (wrong.has("targetId")) return { errors: { form: "notAvailable" }, values };
    return { errors: { ...(wrong.has("reason") && { reason: "reasonRequired" }), ...(wrong.has("details") && { details: "textTooLong" }) }, values };
  }
  const result = await reports.reportChat(user, partnerId, parsed.data);
  if (result.ok) {
    after(notifyAdmins);
    return { errors: {}, values: {}, sent: true };
  }
  return { errors: { form: result.code === "RATE_LIMITED" ? "tooManyRequests" : "notAvailable" }, values };
}

/** An admin marks a report as handled. Fields: id, decision (RESOLVED or DISMISSED). */
export async function handleReport(formData: FormData) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") {
    const lang = String(formData.get("lang") ?? "");
    redirect(`/${hasLocale(lang) ? lang : defaultLocale}`);
  }
  const decision = formData.get("decision");
  if (decision !== "RESOLVED" && decision !== "DISMISSED") return;
  // One that another admin has handled in the meantime stays as it is; the fresh page shows it
  await reports.handleReport(user, String(formData.get("id") ?? ""), decision);
  refresh();
}
