import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { RegisterForm } from "@/components/auth/AuthForms";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/validation";
import { getHomeChoice } from "@/lib/home-choice";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).auth.registerTitle };
}

export default async function RegisterPage({ searchParams }: PageProps<"/[lang]/register">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <AuthCard title={dict.auth.registerTitle}>
      <Suspense fallback={<p className="text-muted">{dict.home.loading}</p>}>
        <Register lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Register({
  lang,
  dict,
  searchParams,
}: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/register">["searchParams"];
}) {
  const { next, role } = await searchParams;
  const nextPath = safeNext(next, "") || undefined;
  if (await getCurrentUser()) redirect(nextPath ?? `/${lang}`);

  // A link that says it, or one from an application or the like, knows better than the choice on the home page
  const employer = role === "EMPLOYER" || (!role && !nextPath && (await getHomeChoice()) === "workers");
  return <RegisterForm lang={lang} next={nextPath} role={employer ? "EMPLOYER" : "SEEKER"} t={dict.auth} checks={dict.validation} />;
}
