import type { BodyOf, Me } from "@baito/contracts";
import { SOCIAL_KINDS } from "@baito/contracts";

export type SocialKind = (typeof SOCIAL_KINDS)[number];

export const socialNames: Record<SocialKind, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
};

/**
 * The API gives what it has stored and takes what people type. A stored WhatsApp number has no "+", and a Facebook
 * page without a name is only a part of a link: without these the server would refuse its own value.
 */
function toTyped(kind: SocialKind, stored: string | null): string {
  if (!stored) return "";
  if (kind === "whatsapp") return `+${stored}`;
  return kind === "facebook" ? `facebook.com/${stored}` : `@${stored}`;
}

export const typedLinks = (links: Me["socialLinks"]) =>
  Object.fromEntries(SOCIAL_KINDS.map((kind) => [kind, toTyped(kind, links[kind])])) as Record<SocialKind, string>;

/** An empty field removes the link, and one that is left out keeps it */
export const linksBody = (typed: Partial<Record<SocialKind, string>>): BodyOf<"updateMe">["socialLinks"] =>
  Object.fromEntries(Object.entries(typed).map(([kind, link]) => [kind, link.trim() || null]));
