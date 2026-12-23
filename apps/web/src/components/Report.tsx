import { Flag } from "lucide-react";
import Link from "next/link";
import type { ReportTarget } from "@baito/contracts";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { ReportButton } from "./ReportButton";
import { reportLinkClass } from "./report-link";

/** "Report" on a job, person, review or offer: nothing on one's own, and for a visitor the login page and back. */
export function Report({
  viewerId,
  ownerId,
  targetType,
  targetId,
  subject,
  back,
  lang,
  dict,
}: {
  viewerId: string | undefined;
  /** Whose content it is */
  ownerId: string;
  targetType: ReportTarget;
  targetId: string;
  /** What is reported, for screen readers */
  subject: string;
  /** This page's address, to come back to after logging in */
  back: string;
  lang: Locale;
  dict: Dictionary;
}) {
  if (viewerId === ownerId) return null;
  if (!viewerId) {
    return (
      <Link href={`/${lang}/login?next=${encodeURIComponent(back)}`} rel="nofollow" aria-label={`${dict.report.button}: ${subject}`} className={reportLinkClass}>
        <Flag className="size-4 shrink-0" aria-hidden />
        {dict.report.button}
      </Link>
    );
  }
  return (
    <ReportButton
      lang={lang}
      targetType={targetType}
      targetId={targetId}
      subject={subject}
      texts={{ report: dict.report, close: dict.offers.close, required: dict.validation.required, maxChars: dict.validation.maxChars }}
    />
  );
}
