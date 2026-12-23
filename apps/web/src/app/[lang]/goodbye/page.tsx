import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { getDictionary, getLocale } from "@/i18n/dictionaries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).account.deleteProfile.goodbyeTitle };
}

/** Where a user lands after deleting their profile (they are already logged out). */
export default async function GoodbyePage() {
  const lang = await getLocale();
  const d = getDictionary(lang).account.deleteProfile;

  return (
    <div className="mx-auto my-6 max-w-lg space-y-4 rounded-sheet bg-token-surface-subtle px-6 py-10 text-center">
      <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden />
      <h1 className="text-heading">{d.goodbyeTitle}</h1>
      <p className="text-muted">{d.goodbyeText}</p>
      <Link href={`/${lang}`} className={buttonClass.primary}>
        {d.goodbyeHome}
      </Link>
    </div>
  );
}
