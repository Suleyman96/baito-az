import "server-only";
import type { JobContact } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { socialUrl } from "@/lib/social-links";

/** What a job must be read with to know its public contact */
export const contactRuleSelect = { contactMethod: true, contactPhone: true, company: { select: { phone: true } } } as const satisfies Prisma.JobSelect;
type JobForContact = Prisma.JobGetPayload<{ select: typeof contactRuleSelect }>;

const NO_CONTACT = { method: "SITE_ONLY", phone: null } as const;

/**
 * How job seekers and visitors may reach the employer about a job. Every place that shows a job's number to someone
 * other than its owner or an admin goes through here: with SITE_ONLY no number leaves, not even the company's.
 */
export function publicContact({ contactMethod, contactPhone, company }: JobForContact): JobContact {
  switch (contactMethod) {
    case "PHONE": {
      const phone = contactPhone ?? company.phone;
      return phone ? { method: "PHONE", phone } : NO_CONTACT;
    }
    case "WHATSAPP":
      // Not the company's number instead: nobody said that it has WhatsApp
      return contactPhone ? { method: "WHATSAPP", phone: contactPhone, url: socialUrl("whatsapp", contactPhone.replace(/\D/g, "")) } : NO_CONTACT;
    case "SITE_ONLY":
      return NO_CONTACT;
  }
}
