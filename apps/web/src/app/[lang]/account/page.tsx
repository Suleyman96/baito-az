import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountForms } from "@/components/auth/AccountForms";
import { AvatarForm } from "@/components/auth/AvatarForm";
import { DeleteAccount } from "@/components/auth/DeleteAccount";
import { PhoneStatus } from "@/components/auth/PhoneCode";
import { ResumeForm } from "@/components/auth/ResumeForm";
import { PageHeader } from "@/components/PageHeader";
import { PanelsSkeleton } from "@/components/Skeletons";
import { pageClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { LINK_KINDS, socialInputValue, socialSelect } from "@/lib/social-links";
import { codeNumber, numbersSelect } from "@/server/services/numbers";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).account.title };
}

export default async function AccountPage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={`${pageClass} mx-auto max-w-3xl`}>
      <PageHeader title={dict.account.title} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <Account lang={lang} dict={dict} />
      </Suspense>
    </div>
  );
}

async function Account({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const current = await getCurrentUser();
  if (!current) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/account`)}`);
  const user = await db.user.findUniqueOrThrow({
    where: { id: current.id },
    select: {
      name: true,
      email: true,
      ...numbersSelect,
      avatarId: true,
      role: true,
      ...socialSelect,
      resume: { select: { id: true, fileName: true, size: true, createdAt: true } },
      company: { select: { name: true, nameKey: true, description: true, phone: true, address: true, latitude: true, longitude: true } },
    },
  });
  const company = user.company;
  const codes = codeNumber(user);

  return (
    <div className="space-y-4">
      {/* key: after a new photo is saved its id changes and the form starts fresh */}
      <AvatarForm key={user.avatarId ?? "none"} lang={lang} dict={dict} name={user.name} avatarId={user.avatarId} />
      {/* CVs are for job seekers; the apply form links here (#resume) */}
      {user.role === "SEEKER" && (
        <div id="resume" className="scroll-mt-24">
          <ResumeForm
            key={user.resume?.id ?? "none"}
            lang={lang}
            dict={dict}
            resume={
              user.resume && {
                id: user.resume.id,
                fileName: user.resume.fileName,
                size: user.resume.size,
                uploadedOn: new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium" }).format(user.resume.createdAt),
              }
            }
          />
        </div>
      )}
      <AccountForms
        lang={lang}
        dict={dict}
        user={{ name: user.name, email: user.email ?? "", phone: user.phone ?? "" }}
        whatsapp={{
          // A number that is only public so far is offered first
          number: user.whatsappPhone ?? (user.whatsapp ? `+${user.whatsapp}` : (user.phone ?? "")),
          shown: user.whatsapp !== null,
          forCodes: codes.number ?? "",
          status: codes.number && <PhoneStatus lang={lang} t={dict.phoneCode} phone={codes.number} confirmed={codes.confirmed} />,
        }}
        company={
          company
            ? {
                // A private person's "company" carries their own name; show it as empty, as at sign-up.
                // Not compared with the user's name: after a rename the old one would come back as a company name
                name: company.nameKey === null ? "" : company.name,
                description: company.description ?? "",
                phone: company.phone ?? "",
                address: company.address ?? "",
                latitude: company.latitude === null ? "" : String(company.latitude),
                longitude: company.longitude === null ? "" : String(company.longitude),
                ...Object.fromEntries(LINK_KINDS.map((kind) => [kind, socialInputValue(kind, user[kind])])),
              }
            : undefined
        }
      />
      {user.role !== "ADMIN" && <DeleteAccount lang={lang} dict={dict} role={user.role} />}
    </div>
  );
}
