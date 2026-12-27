import { after } from "next/server";
import { isSignedByMeta, readMessages, sameSecret } from "@/lib/whatsapp";
import { answerWhatsAppMessage } from "@/server/services/phone-codes";
import { whatsApp } from "@/server/whatsapp";

// Meta reports messages to our WhatsApp number here (docs/whatsapp.md). Neither texts nor numbers are ever logged

export const maxDuration = 30;

const empty = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/** Meta asks once, when this address is typed into its form, whether it is really ours. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (!whatsApp || searchParams.get("hub.mode") !== "subscribe" || !sameSecret(searchParams.get("hub.verify_token") ?? "", whatsApp.verifyToken)) return empty(403);
  return new Response(searchParams.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!whatsApp) return empty(404);
  const body = await request.text();
  if (!isSignedByMeta(body, request.headers.get("x-hub-signature-256"), whatsApp.appSecret)) return empty(401);
  let report: unknown;
  try {
    report = JSON.parse(body);
  } catch {
    return empty(400);
  }
  const messages = readMessages(report, whatsApp.phoneNumberId);
  // Answered at once: Meta repeats a report that takes long
  if (messages.length > 0) after(async () => void (await Promise.all(messages.map(answerWhatsAppMessage))));
  return empty(200);
}
