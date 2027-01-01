import { BellPlus } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import type { JobFilters } from "@/lib/filters";

/** Leads to the alerts with the district and category of this search. Not for employers, who cannot have any. */
export async function AlertLink({ lang, dict, filters: { district, category } }: { lang: Locale; dict: Dictionary; filters: JobFilters }) {
  const user = await getCurrentUser();
  if (user && user.role !== "SEEKER") return null;
  const chosen = new URLSearchParams({ ...(district && { district }), ...(category && { category }) }).toString();
  return (
    <Link href={`/${lang}/my/alerts${chosen ? `?${chosen}` : ""}`} prefetch={false} className={buttonClass.small}>
      <BellPlus className="size-5" aria-hidden />
      {dict.alerts.cta}
    </Link>
  );
}
