import { connection } from "next/server";
import Link from "next/link";
import { buttonClass, cardClass, cardPadding } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { CODE_MINUTES } from "@/lib/phone-code";
import { whatsAppLink } from "@/lib/whatsapp";
import { whatsApp } from "@/server/whatsapp";
import { PhoneCodeForm } from "./PhoneCodeForm";

/** The form with our number and the ready message in the page's language. Only when WhatsApp is set up. */
export function PhoneCode({ lang, dict, purpose, next }: { lang: Locale; dict: Dictionary; purpose: "reset" | "confirm"; next?: string }) {
  if (!whatsApp) return null;
  return (
    <PhoneCodeForm
      lang={lang}
      purpose={purpose}
      next={next}
      link={whatsAppLink(whatsApp.number, dict.phoneCode.message)}
      number={`+${whatsApp.number}`}
      minutes={CODE_MINUTES}
      t={dict.phoneCode}
      auth={dict.auth}
      checks={dict.validation}
    />
  );
}

/** On the "forgot password" page: the way to the WhatsApp code, or whom to ask when there is none. */
export async function ResetByPhone({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  // The settings of the running server, not of the one that built the page
  await connection();
  if (!whatsApp) return <p className="text-small text-muted">{dict.passwordReset.phoneOnly}</p>;
  return (
    <>
      <p className="flex items-center gap-3 text-small text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{dict.phoneCode.or}</p>
      <Link href={`/${lang}/forgot-password/whatsapp`} className={`${buttonClass.secondary} w-full`}>
        {dict.phoneCode.getCode}
      </Link>
    </>
  );
}

/** On the account page: is the number confirmed? */
export function PhoneStatus({ lang, t, phone, confirmed }: { lang: Locale; t: Dictionary["phoneCode"]; phone: string; confirmed: boolean }) {
  if (!whatsApp) return null;
  return (
    <section className={`${cardClass} ${cardPadding} flex flex-wrap items-center gap-x-4 gap-y-3`}>
      <div className="min-w-48 flex-1">
        <h2 className="text-title">{t.section}</h2>
        <p className={`mt-1 text-small ${confirmed ? "font-semibold text-success" : "text-muted"}`}>
          {confirmed && "✓ "}
          {(confirmed ? t.confirmed : t.notConfirmed).replace("{phone}", phone)}
        </p>
      </div>
      {!confirmed && (
        <Link href={`/${lang}/account/confirm-phone`} className={buttonClass.secondary}>
          {t.confirm}
        </Link>
      )}
    </section>
  );
}
