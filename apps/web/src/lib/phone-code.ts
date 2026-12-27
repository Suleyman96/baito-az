// Codes over WhatsApp: the parts without a database, so they are unit-tested. The rest is in server/services/phone-codes.ts
import { createHmac, randomInt } from "node:crypto";
import { defaultLocale, locales, type Locale } from "@/i18n/config";

export const CODE_MINUTES = 10;
/** How often one code may be typed */
export const CODE_ATTEMPTS = 5;

export const newCode = () => String(randomInt(1_000_000)).padStart(6, "0");

/** What is stored of a code: useless for another account or number, and without the key */
export const hashCode = (key: string, { userId, phone, code }: { userId: string; phone: string; code: string }) =>
  createHmac("sha256", key).update(`${userId}:${phone}:${code}`).digest("hex");

const plain = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** The language of the ready message someone sent, also when they changed it; null when it does not ask for a code */
export function askedIn(text: string, readyMessages: Record<Locale, string>): Locale | null {
  const sent = plain(text);
  return locales.find((lang) => sent.includes(plain(readyMessages[lang]))) ?? (sent.includes("baito") ? defaultLocale : null);
}
