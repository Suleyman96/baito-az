import type { JobContact as Contact } from "@baito/contracts";
import { Phone } from "lucide-react";
import type { Dictionary } from "@/i18n/dictionaries";
import { t } from "@/lib/format";
import { SocialIcon } from "./SocialIcons";
import { buttonClass, linkClass } from "./ui";

/** The number to call, or a button that opens a WhatsApp chat. */
export function JobContact({ contact, dict }: { contact: Exclude<Contact, { method: "SITE_ONLY" }>; dict: Dictionary }) {
  if (contact.method === "WHATSAPP") {
    const network = dict.social.names.whatsapp;
    return (
      <a
        href={contact.url}
        // As in SocialLinksList: a new tab that learns nothing about this page
        target="_blank"
        rel="noopener noreferrer nofollow"
        referrerPolicy="no-referrer"
        aria-label={t(dict.social.open, { network, name: contact.phone })}
        className={`${buttonClass.secondary} w-full`}
      >
        <SocialIcon kind="whatsapp" className="size-4.5 shrink-0" />
        {network}: {contact.phone}
      </a>
    );
  }
  return (
    <>
      <p className="text-small text-muted">{dict.job.phone}</p>
      <a href={`tel:${contact.phone.replace(/\s/g, "")}`} className={linkClass}>
        <Phone className="size-4.5" aria-hidden />
        {contact.phone}
      </a>
    </>
  );
}
