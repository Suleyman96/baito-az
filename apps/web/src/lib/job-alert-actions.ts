"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth/session";
import * as alerts from "@/server/services/job-alerts";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

async function requireUser(formData: FormData) {
  const user = await getCurrentUser();
  if (user) return user;
  const lang = text(formData, "lang");
  redirect(`/${hasLocale(lang) ? lang : defaultLocale}/login`);
}

export async function addJobAlert(formData: FormData) {
  await alerts.addAlert(await requireUser(formData), { district: text(formData, "district"), category: text(formData, "category") });
  refresh();
}

export async function removeJobAlert(formData: FormData) {
  await alerts.removeAlert(await requireUser(formData), text(formData, "id"));
  refresh();
}
