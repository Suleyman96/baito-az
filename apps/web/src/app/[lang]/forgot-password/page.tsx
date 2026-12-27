import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { ResetByPhone } from "@/components/auth/PhoneCode";
import { ForgotPasswordForm } from "@/components/auth/PasswordResetForms";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { RESET_LINK_MINUTES } from "@/lib/auth/password-reset";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).passwordReset.forgotTitle };
}

export default async function ForgotPasswordPage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <AuthCard title={dict.passwordReset.forgotTitle}>
      <ForgotPasswordForm lang={lang} minutes={RESET_LINK_MINUTES} t={dict.passwordReset} auth={dict.auth} checks={dict.validation}>
        <Suspense>
          <ResetByPhone lang={lang} dict={dict} />
        </Suspense>
      </ForgotPasswordForm>
    </AuthCard>
  );
}
