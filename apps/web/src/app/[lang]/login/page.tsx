import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/AuthForms";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { loginReason } from "@/lib/auth/login-reason";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/validation";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).auth.loginTitle };
}

export default async function LoginPage({ searchParams }: PageProps<"/[lang]/login">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <AuthCard title={dict.auth.loginTitle}>
      <Suspense fallback={<p className="text-muted">{dict.home.loading}</p>}>
        <Login lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Login({
  lang,
  dict,
  searchParams,
}: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/login">["searchParams"];
}) {
  const { next, reset } = await searchParams;
  const nextPath = safeNext(next, "") || undefined;
  if (await getCurrentUser()) redirect(nextPath ?? `/${lang}`);

  const reason = loginReason(nextPath);

  return (
    <LoginForm
      lang={lang}
      next={nextPath}
      reason={reason && dict.auth[reason]}
      // After a password reset (password-reset-actions.ts)
      notice={reset === "1" ? dict.passwordReset.doneNotice : undefined}
      forgotLink={dict.passwordReset.forgotLink}
      t={dict.auth}
      checks={dict.validation}
    />
  );
}
