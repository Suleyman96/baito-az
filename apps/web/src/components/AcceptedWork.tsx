import type { AcceptedWork as Work } from "@baito/contracts";
import { MapPin } from "lucide-react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { districtName, formatPlace, t } from "@/lib/format";
import { JobContact } from "./JobContact";
import { WorkTime } from "./JobPay";

/** What a hired job seeker needs to know: when and where they work, and how to reach the employer. Stays when the job's own page is gone. */
export function AcceptedWork({ lang, dict, work, address }: { lang: Locale; dict: Dictionary; work: Work; /** A private person's, for this job seeker only */ address: string | null }) {
  const { workStart, durationHours, place, contact } = work;
  const placeName = place.name ? formatPlace({ name: place.name, district: { slug: place.district } }, dict) : districtName(dict, place.district);
  const lines = [t(dict.applications.workPlace, { place: placeName }), ...(address ? [t(dict.applications.workAddress, { address })] : [])];
  return (
    <div className="basis-full space-y-1.5 rounded-control bg-success-soft px-4 py-3 text-small">
      <p className="font-semibold text-success">{dict.applications.hired}</p>
      <WorkTime job={{ workStart: workStart ? new Date(workStart) : null, durationHours, workersNeeded: null }} lang={lang} dict={dict} />
      {lines.map((line) => (
        <p key={line} className="flex items-start gap-1.5">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{line}</span>
        </p>
      ))}
      {contact.method === "SITE_ONLY" ? (
        <p>{dict.applications.employerWillContact}</p>
      ) : (
        <div className="max-w-xs pt-1.5">
          <JobContact contact={contact} dict={dict} />
        </div>
      )}
    </div>
  );
}
