import { MailPlus } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { whatsApp } from "@/server/whatsapp";
import { linkClass } from "../ui";

/**
 * Where people wait for an answer: without an email they hear of it only when they open the site. Left out for an
 * account that EmailReminder asks for an email on every page already.
 */
export async function EmailNews({ lang, t }: { lang: Locale; t: Dictionary["account"] }) {
  const user = await getCurrentUser();
  if (!user || user.hasEmail || !whatsApp || user.phone === "none") return null;
  return (
    <p role="note" className="flex flex-wrap items-center gap-x-3 rounded-control bg-token-surface-subtle px-4 py-1.5 text-small">
      <MailPlus className="size-4 shrink-0" aria-hidden />
      <span className="min-w-48 flex-1 py-1.5">{t.emailNews}</span>
      <Link href={`/${lang}/account#account-details`} className={linkClass}>
        {t.emailReminderAction}
      </Link>
    </p>
  );
}
