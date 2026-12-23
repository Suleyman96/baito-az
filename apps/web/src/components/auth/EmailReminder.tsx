import { MailPlus } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { linkClass } from "../ui";
import { getCurrentUser } from "@/lib/auth/session";

/**
 * Shown on every page to a logged-in account without email: without one, a forgotten password can
 * only be reset by an admin. Goes away once an email is saved in the profile.
 */
export async function EmailReminder({ lang, t }: { lang: Locale; t: Dictionary["account"] }) {
  const user = await getCurrentUser();
  if (!user || user.hasEmail) return null;
  return (
    <p role="note" className="mb-6 flex flex-wrap items-center gap-x-3 rounded-control bg-brand-soft px-4 py-1.5 text-small">
      <MailPlus className="size-4 shrink-0" aria-hidden />
      <span className="min-w-48 flex-1 py-1.5">{t.emailReminder}</span>
      <Link href={`/${lang}/account#account-details`} className={linkClass}>
        {t.emailReminderAction}
      </Link>
    </p>
  );
}
