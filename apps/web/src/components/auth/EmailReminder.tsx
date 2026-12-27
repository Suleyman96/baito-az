import { MailPlus, Smartphone } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { whatsApp } from "@/server/whatsapp";
import { NotOnPage } from "../NotOnPage";
import { linkClass } from "../ui";

/**
 * Shown on every page to a logged-in account whose owner could not reset a forgotten password: one without email, and
 * without a confirmed number when WhatsApp is set up. Goes away once an email is saved or the number is confirmed.
 */
export async function EmailReminder({ lang, t, phoneCode }: { lang: Locale; t: Dictionary["account"]; phoneCode: Dictionary["phoneCode"] }) {
  const user = await getCurrentUser();
  if (!user || user.hasEmail || (whatsApp && user.phone === "confirmed")) return null;
  const confirmPage = `/${lang}/account/confirm-phone`;
  const byPhone = whatsApp && user.phone === "unconfirmed";
  const Icon = byPhone ? Smartphone : MailPlus;
  return (
    <NotOnPage path={confirmPage}>
      <p role="note" className="mb-6 flex flex-wrap items-center gap-x-3 rounded-control bg-brand-soft px-4 py-1.5 text-small">
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="min-w-48 flex-1 py-1.5">{byPhone ? phoneCode.reminder : t.emailReminder}</span>
        <Link href={byPhone ? confirmPage : `/${lang}/account#account-details`} className={linkClass}>
          {byPhone ? phoneCode.confirm : t.emailReminderAction}
        </Link>
      </p>
    </NotOnPage>
  );
}
