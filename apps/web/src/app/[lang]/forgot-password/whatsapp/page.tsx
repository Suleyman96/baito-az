import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { PhoneCode } from "@/components/auth/PhoneCode";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { whatsApp } from "@/server/whatsapp";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).phoneCode.title };
}

/** "Forgot password" for the number of an account: a code over WhatsApp leads to the page for the new password */
export default async function ResetByPhonePage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <AuthCard title={dict.phoneCode.title}>
      <Suspense fallback={<p className="text-muted">{dict.home.loading}</p>}>
        <Reset lang={lang} dict={dict} />
      </Suspense>
    </AuthCard>
  );
}

async function Reset({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  await connection();
  if (!whatsApp) redirect(`/${lang}/forgot-password`);
  return <PhoneCode lang={lang} dict={dict} purpose="reset" />;
}
