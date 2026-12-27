// WhatsApp through Meta's Cloud API: the parts without a database or settings, so they are unit-tested with a fake fetch.
// People write to us first and we only answer, which Meta does not charge for (docs/whatsapp.md)
import { createHmac, timingSafeEqual } from "node:crypto";

export type WhatsAppSettings = { number: string; phoneNumberId: string; token: string; appSecret: string; verifyToken: string };

/** The settings, or null when one is missing: then the site does not offer WhatsApp. */
export function readWhatsAppSettings(env: Record<string, string | undefined>): WhatsAppSettings | null {
  const value = (name: string) => env[name]?.trim() ?? "";
  const settings = {
    number: value("WHATSAPP_NUMBER").replace(/\D/g, ""),
    phoneNumberId: value("WHATSAPP_PHONE_NUMBER_ID"),
    token: value("WHATSAPP_TOKEN"),
    appSecret: value("WHATSAPP_APP_SECRET"),
    verifyToken: value("WHATSAPP_VERIFY_TOKEN"),
  };
  return Object.values(settings).every(Boolean) && settings.verifyToken.length >= 16 ? settings : null;
}

/** Opens WhatsApp with this message to us, ready to be sent */
export const whatsAppLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

export function sameSecret(given: string, expected: string): boolean {
  // Hashed first: timingSafeEqual needs the same length, and a different one must not answer sooner
  const digest = (s: string) => createHmac("sha256", "compare").update(s).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/** Did Meta send this body? `signature`: the X-Hub-Signature-256 header */
export const isSignedByMeta = (body: string, signature: string | null, appSecret: string) =>
  signature !== null && sameSecret(signature, `sha256=${createHmac("sha256", appSecret).update(body).digest("hex")}`);

/** `from`: the sender's number in digits */
export type IncomingMessage = { id: string; from: string; text: string; sentAt: Date };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const list = (v: unknown) => (Array.isArray(v) ? v.filter(isObject) : []);

/**
 * The text messages to our number in a report from Meta. Reports about our own messages have none. A sender whose
 * number WhatsApp hides (someone with a username who never wrote to us) is left out: there is no account to find.
 */
export function readMessages(report: unknown, phoneNumberId: string): IncomingMessage[] {
  if (!isObject(report)) return [];
  return list(report.entry)
    .flatMap((entry) => list(entry.changes))
    .map((change) => change.value)
    .filter((value): value is Record<string, unknown> => isObject(value) && isObject(value.metadata) && value.metadata.phone_number_id === phoneNumberId)
    .flatMap((value) => list(value.messages))
    .flatMap(({ id, from, timestamp, text }) =>
      typeof id === "string" && typeof from === "string" && isObject(text) && typeof text.body === "string"
        ? [{ id, from, text: text.body, sentAt: new Date(Number(timestamp) * 1000) }]
        : [],
    );
}

/** Answers someone who wrote to us within the last 24 hours. The error never has the number or the text. */
export async function sendWhatsAppText(settings: WhatsAppSettings, to: string, body: string, doFetch: typeof fetch = fetch) {
  const res = await doFetch(`https://graph.facebook.com/v25.0/${settings.phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${settings.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body, preview_url: false } }),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return;
  const answer: unknown = await res.json().catch(() => null);
  const code = isObject(answer) && isObject(answer.error) ? answer.error.code : undefined;
  throw new Error(`WhatsApp ${res.status}, error ${typeof code === "number" ? code : "unknown"}`);
}
