import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { PhoneCode } from "@/components/auth/PhoneCode";
import { linkClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/validation";
import { db } from "@/lib/db";
import { codeNumber, numbersSelect } from "@/server/services/numbers";
import { whatsApp } from "@/server/whatsapp";

type SearchParams = PageProps<"/[lang]/account/confirm-phone">["searchParams"];

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).phoneCode.confirmTitle };
}

/** After signing up with a number (?next=...), and later from the account page */
export default async function ConfirmPhonePage({ searchParams }: PageProps<"/[lang]/account/confirm-phone">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <AuthCard title={dict.phoneCode.confirmTitle}>
      <Suspense fallback={<p className="text-muted">{dict.home.loading}</p>}>
        <Confirm lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Confirm({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const next = safeNext((await searchParams).next, `/${lang}/account`);
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/account/confirm-phone`)}`);
  const { number, confirmed } = codeNumber(await db.user.findUniqueOrThrow({ where: { id: user.id }, select: numbersSelect }));
  if (!whatsApp || !number || confirmed) redirect(next);

  return (
    <div className="space-y-6">
      <p className="text-muted">{dict.phoneCode.confirmText.replace("{phone}", number)}</p>
      <PhoneCode lang={lang} dict={dict} purpose="confirm" next={next} />
      <p className="text-center">
        <Link href={`/${lang}/account#whatsapp`} className={linkClass}>
          {dict.phoneCode.otherNumber}
        </Link>
      </p>
    </div>
  );
}
