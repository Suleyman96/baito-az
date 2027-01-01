import "server-only";
import { defaultLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { newResetToken } from "@/lib/auth/password-reset";
import { db } from "@/lib/db";
import { askedIn, CODE_ATTEMPTS, CODE_MINUTES, hashCode, newCode } from "@/lib/phone-code";
import { sendNumberRequest, sendWhatsAppText, type IncomingMessage } from "@/lib/whatsapp";
import { describeError } from "@/server/log";
import { whatsApp } from "@/server/whatsapp";
import { byNumber, codeNumber, numbersSelect } from "./numbers";
import { checkLimits } from "./rate-limit";
import { fail, failForm, type Client, type Failure, type Viewer } from "./result";

// Someone writes to our WhatsApp number, and the code comes back as the answer. So it only reaches the
// WhatsApp of that number, whatever number was typed on the site. With it the owner confirms the number or sets a new password

const readyMessages: Record<Locale, string> = {
  az: getDictionary("az").phoneCode.message,
  en: getDictionary("en").phoneCode.message,
  ja: getDictionary("ja").phoneCode.message,
  ru: getDictionary("ru").phoneCode.message,
};

export type CodeError = "codeWrong" | "useEmail" | "notConfirmed" | "tooManyRequests";

/** The same as an error of the API */
export function codeProblem(error: CodeError): Failure<CodeError> {
  if (error === "codeWrong") return fail("VALIDATION", { code: error });
  return failForm(error === "tooManyRequests" ? "RATE_LIMITED" : "CONFLICT", error);
}

/** A message Meta reports later than this is not answered: nobody waits for the code any more */
const OLDEST_MESSAGE = CODE_MINUTES * 60 * 1000;

/** Is there a free answer left this month? `phone`: null while WhatsApp hides it */
async function takeAnswer(phone: string | null): Promise<boolean> {
  const month = new Date().toISOString().slice(0, 7);
  const abroad = phone !== null && !phone.startsWith("+994");
  if (!(await checkLimits([["whatsappAbroad", abroad ? month : null], ["whatsappMonth", month]], "tooManyRequests"))) return true;
  console.error(abroad ? "The WhatsApp answers for numbers from abroad are used up this month" : "The free WhatsApp answers of this month are used up: no more codes are sent");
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
    const phone = message.from && `+${message.from}`;
    const sender = phone ?? message.senderId;
    if (await checkLimits([["whatsappMessage", message.id], ["phoneCodeHour", sender], ["phoneCodeDay", sender]], "tooManyRequests")) return;

    if (!message.from || !phone) {
      if (message.senderId && (await takeAnswer(null))) await sendNumberRequest(whatsApp, message.senderId, t.shareNumber);
      return;
    }
    const user = await db.user.findFirst({ where: byNumber(phone), select: { id: true, blockedAt: true } });
    if (user?.blockedAt || !(await takeAnswer(phone))) return;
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

/** The number in the condition: it may have been changed in this very moment. A confirmed one keeps its date */
async function markConfirmed(id: string, number: string) {
  await db.user.updateMany({ where: { id, phone: number, phoneVerifiedAt: null }, data: { phoneVerifiedAt: new Date() } });
  await db.user.updateMany({ where: { id, whatsappPhone: number, whatsappVerifiedAt: null }, data: { whatsappVerifiedAt: new Date() } });
}

/** Confirms the viewer's own number: the one for WhatsApp, or else the contact number. */
export async function confirmPhone(viewer: Pick<Viewer, "id">, code: string, client: Client): Promise<{ error?: CodeError }> {
  if (await checkLimits([["phoneCodeIp", client.ip]], "tooManyRequests")) return { error: "tooManyRequests" };
  const { number } = codeNumber(await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: numbersSelect }));
  if (!number || !(await takeCode(viewer.id, number, code))) return { error: "codeWrong" };
  await markConfirmed(viewer.id, number);
  return {};
}

/**
 * Trades a code for a password reset link. An unknown number gets the answer of a wrong code, so it does not tell which
 * numbers are registered.
 *
 * An account that has another way in needs this number confirmed before: otherwise a mistyped number would give its real
 * owner a stranger's account. Admins always use their email.
 */
export async function resetWithCode(phone: string, code: string, client: Client): Promise<{ token: string } | { error: CodeError }> {
  if (await checkLimits([["phoneCodeIp", client.ip]], "tooManyRequests")) return { error: "tooManyRequests" };
  const user = await db.user.findFirst({ where: byNumber(phone), select: { id: true, role: true, email: true, blockedAt: true, ...numbersSelect } });
  if (!user || user.blockedAt || !(await takeCode(user.id, phone, code))) return { error: "codeWrong" };
  const confirmed = phone === user.phone ? user.phoneVerifiedAt : user.whatsappVerifiedAt;
  if (user.role === "ADMIN" || (user.email && !confirmed)) return { error: "useEmail" };
  // Without an email. The contact number is the account's first one, so only the WhatsApp number can be the odd one
  if (phone !== user.phone && user.phone && !confirmed) return { error: "notConfirmed" };

  await markConfirmed(user.id, phone);
  const { token, hash } = newResetToken();
  await db.passwordResetToken.create({ data: { id: hash, userId: user.id, expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000) } });
  return { token };
}

export async function deleteExpiredCodes() {
  await db.phoneCode.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}
