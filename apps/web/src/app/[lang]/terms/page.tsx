import type { Metadata } from "next";
import { LegalDocumentPage } from "@/components/legal/LegalDocument";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { termsOfUse } from "@/i18n/legal/az";
import { pageAddress } from "@/lib/page-address";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).legal.termsTitle, alternates: await pageAddress("/terms") };
}

// Static content: the whole page is prerendered per language
export default async function TermsPage() {
  const lang = await getLocale();
  return <LegalDocumentPage doc={termsOfUse} dict={getDictionary(lang)} isAz={lang === "az"} />;
}
