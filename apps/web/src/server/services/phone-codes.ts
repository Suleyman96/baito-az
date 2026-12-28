import "server-only";
import { defaultLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { newResetToken } from "@/lib/auth/password-reset";
import { normalizePhone } from "@/lib/auth/validation";
import { db } from "@/lib/db";
import { askedIn, CODE_ATTEMPTS, CODE_MINUTES, hashCode, newCode } from "@/lib/phone-code";
import { sendNumberRequest, sendWhatsAppText, type IncomingMessage } from "@/lib/whatsapp";
import { describeError } from "@/server/log";
import { whatsApp } from "@/server/whatsapp";
import { checkLimits } from "./rate-limit";
import type { Client, Viewer } from "./result";

// Someone writes to our WhatsApp number, and the code comes back as the answer. So it only reaches the
// WhatsApp of that number, whatever number was typed on the site. With it the owner confirms the number or sets a new password

const readyMessages: Record<Locale, string> = {
  az: getDictionary("az").phoneCode.message,
  en: getDictionary("en").phoneCode.message,
  ja: getDictionary("ja").phoneCode.message,
  ru: getDictionary("ru").phoneCode.message,
};

export type CodeError = "codeWrong" | "useEmail" | "tooManyRequests";

/** A message Meta reports later than this is not answered: nobody waits for the code any more */
const OLDEST_MESSAGE = CODE_MINUTES * 60 * 1000;

/** Is there a free answer left this month? */
async function takeAnswer(): Promise<boolean> {
  if (!(await checkLimits([["whatsappMonth", new Date().toISOString().slice(0, 7)]], "tooManyRequests"))) return true;
  console.error("The free WhatsApp answers of this month are used up: no more codes are sent");
  return false;
}

/**
 * Answers a message that asks for a code. Someone whose number WhatsApp hides is first asked to share it. Runs after our
 * answer to Meta and never throws.
 */
export async function answerWhatsAppMessage(message: IncomingMessage): Promise<void> {
  try {
    if (!whatsApp) return;
    // A shared number has no words, so its answer is in the site's first language
    const lang = message.text === null ? defaultLocale : askedIn(message.text, readyMessages);
    if (!lang || !(Date.now() - message.sentAt.getTime() < OLDEST_MESSAGE)) return;
    const t = getDictionary(lang).phoneCode;
    const phone = message.from && (normalizePhone(`+${message.from}`) ?? message.from);
    const sender = phone ?? message.senderId;
    if (await checkLimits([["whatsappMessage", message.id], ["phoneCodeHour", sender], ["phoneCodeDay", sender]], "tooManyRequests")) return;

    if (!message.from || !phone) {
      if (message.senderId && (await takeAnswer())) await sendNumberRequest(whatsApp, message.senderId, t.shareNumber);
      return;
    }
    const user = await db.user.findUnique({ where: { phone }, select: { id: true, blockedAt: true } });
    if (user?.blockedAt || !(await takeAnswer())) return;
    const text = user ? t.answer.replace("{code}", await createCode(user.id, phone, whatsApp.appSecret)).replace("{minutes}", String(CODE_MINUTES)) : t.noAccount;
    // Always to the number itself, never to the sender's id: whoever shared it, only its owner sees the code
    await sendWhatsAppText(whatsApp, message.from, text);
  } catch (e) {
    console.error("Could not answer a WhatsApp message:", describeError(e));
  }
}

/** A new code for the account, in place of the last one */
async function createCode(userId: string, phone: string, key: string) {
  const code = newCode();
  const data = { phone, codeHash: hashCode(key, { userId, phone, code }), attempts: 0, expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000) };
  await db.phoneCode.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return code;
}

/** Is this the code of this account and number? A right one works once, and shows that the number is the owner's. */
async function takeCode(userId: string, phone: string, code: string): Promise<boolean> {
  if (!whatsApp) return false;
  // Counted before it is compared, so many tries at once cannot slip through
  const [row] = await db.phoneCode.updateManyAndReturn({
    where: { userId, phone, attempts: { lt: CODE_ATTEMPTS }, expiresAt: { gt: new Date() } },
    data: { attempts: { increment: 1 } },
    select: { codeHash: true },
  });
  const codeHash = hashCode(whatsApp.appSecret, { userId, phone, code });
  if (row?.codeHash !== codeHash) return false;
  return (await db.phoneCode.deleteMany({ where: { userId, codeHash } })).count === 1;
}

/** Confirms the viewer's own number. */
export async function confirmPhone(viewer: Pick<Viewer, "id">, code: string, client: Client): Promise<{ error?: CodeError }> {
  if (await checkLimits([["phoneCodeIp", client.ip]], "tooManyRequests")) return { error: "tooManyRequests" };
  const { phone } = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { phone: true } });
  if (!phone || !(await takeCode(viewer.id, phone, code))) return { error: "codeWrong" };
  // The number in the condition: it may have been changed in this very moment
  await db.user.updateMany({ where: { id: viewer.id, phone }, data: { phoneVerifiedAt: new Date() } });
  return {};
}

/**
 * Trades a code for a password reset link. An unknown number gets the answer of a wrong code, so it does not tell which
 * numbers are registered.
 *
 * An account that also has an email needs a number confirmed before: otherwise a mistyped number would give its real
 * owner a stranger's account. Admins always use their email.
 */
export async function resetWithCode(phone: string, code: string, client: Client): Promise<{ token: string } | { error: CodeError }> {
  if (await checkLimits([["phoneCodeIp", client.ip]], "tooManyRequests")) return { error: "tooManyRequests" };
  const user = await db.user.findUnique({ where: { phone }, select: { id: true, role: true, email: true, phoneVerifiedAt: true, blockedAt: true } });
  if (!user || user.blockedAt || !(await takeCode(user.id, phone, code))) return { error: "codeWrong" };
  if (user.role === "ADMIN" || (user.email && !user.phoneVerifiedAt)) return { error: "useEmail" };

  const { token, hash } = newResetToken();
  await db.$transaction([
    db.user.updateMany({ where: { id: user.id, phone }, data: { phoneVerifiedAt: user.phoneVerifiedAt ?? new Date() } }),
    db.passwordResetToken.create({ data: { id: hash, userId: user.id, expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000) } }),
  ]);
  return { token };
}

export async function deleteExpiredCodes() {
  await db.phoneCode.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}
