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

/**
 * `from`: the sender's number in digits, null when WhatsApp hides it. `senderId`: Meta's own id of the sender, which can
 * be answered too. `text`: null when the sender pressed our button to share the number, which is then in `from`.
 */
export type IncomingMessage = { id: string; from: string | null; senderId: string | null; text: string | null; sentAt: Date };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const list = (v: unknown) => (Array.isArray(v) ? v.filter(isObject) : []);

/**
 * The number shared with the button of `sendNumberRequest`. Any other contact card can be somebody else's: Meta marks
 * those as "other".
 */
function sharedNumber(contacts: unknown): string | null {
  const [card, ...more] = list(contacts);
  if (!card || more.length > 0 || card.origin !== "contact_request") return null;
  const [phone, ...others] = list(card.phones);
  return phone && others.length === 0 && typeof phone.wa_id === "string" ? phone.wa_id : null;
}

/** The texts and shared numbers sent to our number, in a report from Meta. Reports about our own messages have none. */
export function readMessages(report: unknown, phoneNumberId: string): IncomingMessage[] {
  if (!isObject(report)) return [];
  return list(report.entry)
    .flatMap((entry) => list(entry.changes))
    .map((change) => change.value)
    .filter((value): value is Record<string, unknown> => isObject(value) && isObject(value.metadata) && value.metadata.phone_number_id === phoneNumberId)
    .flatMap((value) => list(value.messages))
    .flatMap((message): IncomingMessage[] => {
      const { id, timestamp, text } = message;
      if (typeof id !== "string") return [];
      const senderId = typeof message.from_user_id === "string" ? message.from_user_id : null;
      const common = { id, senderId, sentAt: new Date(Number(timestamp) * 1000) };
      if (message.type === "contacts") {
        const from = sharedNumber(message.contacts);
        return from ? [{ ...common, from, text: null }] : [];
      }
      const from = typeof message.from === "string" ? message.from : null;
      return (from || senderId) && isObject(text) && typeof text.body === "string" ? [{ ...common, from, text: text.body }] : [];
    });
}

/** Sends one answer. The error never has the number or the text. */
async function send(settings: WhatsAppSettings, message: Record<string, unknown>, doFetch: typeof fetch) {
  const res = await doFetch(`https://graph.facebook.com/v25.0/${settings.phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${settings.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...message }),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return;
  const answer: unknown = await res.json().catch(() => null);
  const code = isObject(answer) && isObject(answer.error) ? answer.error.code : undefined;
  throw new Error(`WhatsApp ${res.status}, error ${typeof code === "number" ? code : "unknown"}`);
}

/** Answers someone who wrote to us within the last 24 hours. */
export const sendWhatsAppText = (settings: WhatsAppSettings, to: string, body: string, doFetch: typeof fetch = fetch) =>
  send(settings, { to, type: "text", text: { body, preview_url: false } }, doFetch);

/** Answers someone whose number is hidden, with WhatsApp's button to share it. The button's words are WhatsApp's own. */
export const sendNumberRequest = (settings: WhatsAppSettings, senderId: string, body: string, doFetch: typeof fetch = fetch) =>
  send(settings, { recipient: senderId, type: "interactive", interactive: { type: "request_contact_info", body: { text: body }, action: { name: "request_contact_info" } } }, doFetch);
