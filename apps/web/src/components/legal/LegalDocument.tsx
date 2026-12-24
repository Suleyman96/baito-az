import type { ReactNode } from "react";
import { legal } from "@/config/legal";
import { site } from "@/config/site";
import { noticeClass } from "../ui";
import type { Dictionary } from "@/i18n/dictionaries";

/** A paragraph, or a bulleted list */
export type LegalBlock = string | { list: string[] };
export type LegalSection = { id: string; title: string; blocks: LegalBlock[] };
export type LegalDocument = { title: string; lead: string; sections: LegalSection[] };

// {token} in the texts → its value from the config, with what to fill in when it is still empty
const TOKENS: Record<string, { value: string; missing: string }> = {
  site: { value: site.name, missing: "saytın adı" },
  operatorName: { value: legal.operator.name, missing: "operatorun tam hüquqi adı" },
  operatorTaxId: { value: legal.operator.taxId, missing: "VÖEN" },
  operatorAddress: { value: legal.operator.address, missing: "hüquqi ünvan" },
  operatorEmail: { value: legal.operator.email, missing: "məxfilik sorğuları üçün e-poçt" },
  operatorPhone: { value: legal.operator.phone, missing: "əlaqə telefonu" },
  hosting: { value: legal.hosting, missing: "hostinq provayderi və ölkə" },
  responseDays: { value: legal.responseDays, missing: "cavab müddəti (gün)" },
  backupRetention: { value: legal.backupRetention, missing: "ehtiyat nüsxələrin saxlanma müddəti" },
};

/** Replaces {tokens}; an empty value shows as a highlighted placeholder, so nothing is ever invented */
function fill(text: string): ReactNode[] {
  return text.split(/(\{[a-zA-Z]+\})/).map((part, i) => {
    const token = TOKENS[part.slice(1, -1)];
    if (!token) return part;
    if (token.value) return token.value;
    return (
      <mark key={i} className="rounded bg-warning-soft px-1 font-semibold text-warning">
        [doldurulmalıdır: {token.missing}]
      </mark>
    );
  });
}

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

/**
 * A legal text (Privacy Policy, Terms of Use): title, effective date, contents and numbered sections.
 * The text itself is Azerbaijani only; other languages get a note saying so.
 */
export function LegalDocumentPage({ doc, dict, isAz }: { doc: LegalDocument; dict: Dictionary; isAz: boolean }) {
  const t = dict.legal;
  return (
    <div className="space-y-8 lg:space-y-10 lg:pb-10 lg:pt-3">
      <header className="space-y-2">
        <h1 lang="az" className="max-w-3xl text-heading lg:text-display">{doc.title}</h1>
        <p lang="az" className="max-w-2xl leading-relaxed text-muted lg:text-lg">{fill(doc.lead)}</p>
        <p className="text-small text-muted">
          {t.effective}: {formatDate(legal.effectiveDate)}
        </p>
      </header>

      {!isAz && (
        <p className={noticeClass.info}>{t.azOnly}</p>
      )}

      <div className="grid gap-8 lg:grid-cols-[16rem_1fr] lg:items-start">
        <nav aria-label={t.contents} className="space-y-2 rounded-card bg-token-surface-subtle p-5 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
          <p className="text-label">{t.contents}</p>
          <ol lang="az" className="text-small">
            {doc.sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="flex min-h-11 items-center text-muted hover:text-foreground hover:underline lg:min-h-9">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div lang="az" className="min-w-0 space-y-8">
          {doc.sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-24 space-y-3">
              <h2 className="text-title">
                {i + 1}. {s.title}
              </h2>
              {s.blocks.map((b, j) =>
                typeof b === "string" ? (
                  <p key={j} className="max-w-3xl leading-relaxed text-muted">
                    {fill(b)}
                  </p>
                ) : (
                  <ul key={j} className="max-w-3xl list-disc space-y-2 pl-5 leading-relaxed text-muted marker:text-brand">
                    {b.list.map((item, k) => (
                      <li key={k}>{fill(item)}</li>
                    ))}
                  </ul>
                ),
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
