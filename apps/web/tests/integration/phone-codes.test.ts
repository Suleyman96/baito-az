import { createHmac, randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as codeResetRoute from "@/app/api/v1/auth/password-reset/code/route";
import * as configRoute from "@/app/api/v1/config/route";
import * as confirmRoute from "@/app/api/v1/me/phone/confirm/route";
import * as whatsappRoute from "@/app/api/v1/me/whatsapp/route";
import { GET, POST } from "@/app/api/whatsapp/route";
import { getDictionary } from "@/i18n/dictionaries";
import { updateAccount } from "@/lib/auth/account-actions";
import { register } from "@/lib/auth/actions";
import { hashResetToken } from "@/lib/auth/password-reset";
import { resetPassword } from "@/lib/auth/password-reset-actions";
import { confirmPhone, resetWithCode } from "@/lib/auth/phone-code-actions";
import { db } from "@/lib/db";
import { softDeleteUser } from "@/server/services/account-deletion";
import { deleteExpiredCodes } from "@/server/services/phone-codes";
import * as api from "./api";
import { createAdmin, createSeeker, PASSWORD } from "./data";
import { actAs, afterResponse, form, redirectOf } from "./request";

// No message leaves the tests: what the site would send to Meta is caught here
const sent: { to: string; text: string; asksNumber?: true }[] = [];
let metaAnswers = 200;

beforeEach(async () => {
  sent.length = 0;
  metaAnswers = 200;
  await db.rateLimit.deleteMany();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(url).toMatch(/^https:\/\/graph\.facebook\.com\/v[\d.]+\/test-number-id\/messages$/);
    const { to, recipient, text, interactive } = JSON.parse(String(init.body));
    sent.push(interactive ? { to: recipient, text: interactive.body.text, asksNumber: true } : { to, text: text.body });
    return Response.json(metaAnswers === 200 ? {} : { error: { code: 131047 } }, { status: metaAnswers });
  });
});
afterEach(() => vi.unstubAllGlobals());

const newNumber = () => `+99455${String(Math.floor(2_000_000 + Math.random() * 7_999_999))}`;
const ready = getDictionary("en").phoneCode;

async function phoneUser({ email = false, confirmed = false } = {}) {
  const phone = newNumber();
  const user = await createSeeker();
  await db.user.update({ where: { id: user.id }, data: { phone, ...(email ? {} : { email: null }), phoneVerifiedAt: confirmed ? new Date() : null } });
  return { ...user, phone };
}

function report(from: string | undefined, { text = ready.message, id = `wamid.${randomUUID()}`, sentAt = Date.now(), numberId = "test-number-id" } = {}) {
  const message = { id, from, timestamp: String(Math.floor(sentAt / 1000)), type: "text", text: { body: text } };
  return JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: numberId }, messages: [message] } }] }] });
}

/** A message from someone with a WhatsApp username: Meta names no number. `shares`: they pressed our button to share it */
function hiddenReport(senderId: string, { shares, origin = "contact_request", text = ready.message }: { shares?: string; origin?: string; text?: string } = {}) {
  const content = shares ? { type: "contacts", contacts: [{ origin, phones: [{ phone: shares, wa_id: shares.slice(1) }] }] } : { type: "text", text: { body: text } };
  const message = { id: `wamid.${randomUUID()}`, from_user_id: senderId, timestamp: String(Math.floor(Date.now() / 1000)), ...content };
  return JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: "test-number-id" }, messages: [message] } }] }] });
}

async function deliver(body: string, secret = "test-app-secret") {
  const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  const response = await POST(new Request("http://localhost/api/whatsapp", { method: "POST", body, headers: { "X-Hub-Signature-256": signature } }));
  await Promise.all(afterResponse);
  return response.status;
}

/** Writes to us from this number and returns the code of the answer */
async function askForCode(phone: string) {
  await deliver(report(phone.slice(1)));
  return /\b\d{6}\b/.exec(sent.at(-1)!.text)![0];
}

const user = (id: string) => db.user.findUniqueOrThrow({ where: { id } });
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
const tokenOf = (address: string) => new URL(address, "http://localhost").searchParams.get("token")!;

test("Meta's question about the address is answered only with our own word", async () => {
  const ask = (token: string) => GET(new Request(`http://localhost/api/whatsapp?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=4711`));
  const right = await ask("test-verify-token");
  expect([right.status, await right.text()]).toEqual([200, "4711"]);
  expect((await ask("something-else")).status).toBe(403);
});

test("a report without Meta's signature is refused", async () => {
  const person = await phoneUser();
  expect(await deliver(report(person.phone.slice(1)), "another-secret")).toBe(401);
  expect(sent).toEqual([]);
  expect(await db.phoneCode.count({ where: { userId: person.id } })).toBe(0);
});

test("a code goes to the number that wrote, and sets a new password once", async () => {
  const person = await phoneUser();
  await actAs(person);
  const code = await askForCode(person.phone);
  expect(sent).toEqual([{ to: person.phone.slice(1), text: ready.answer.replace("{code}", code).replace("{minutes}", "10") }]);
  // Never kept as it is
  expect(JSON.stringify(await db.phoneCode.findUnique({ where: { userId: person.id } }))).not.toContain(code);

  expect(await resetWithCode(undefined, form({ phone: person.phone, code: wrong(code) }))).toMatchObject({ error: "codeWrong" });
  const address = await redirectOf(resetWithCode(undefined, form({ phone: `0${person.phone.slice(4)}`, code })));
  expect(address).toMatch(/^\/en\/reset-password\?token=/);
  expect((await user(person.id)).phoneVerifiedAt).not.toBeNull();
  expect(await resetWithCode(undefined, form({ phone: person.phone, code }))).toMatchObject({ error: "codeWrong" });

  expect(await redirectOf(resetPassword(undefined, form({ token: tokenOf(address), password: "brand-new-1234" })))).toBe("/en/login?reset=1");
  expect((await user(person.id)).passwordHash).not.toBe(person.passwordHash);
  expect(await db.session.count({ where: { userId: person.id } })).toBe(0);
});

test("a code from one account opens no other", async () => {
  const [person, other] = [await phoneUser(), await phoneUser()];
  const code = await askForCode(person.phone);
  await askForCode(other.phone);
  const otherCode = /\b\d{6}\b/.exec(sent.at(-1)!.text)![0];
  if (code !== otherCode) expect(await resetWithCode(undefined, form({ phone: other.phone, code }))).toMatchObject({ error: "codeWrong" });
  expect(await resetWithCode(undefined, form({ phone: newNumber(), code }))).toMatchObject({ error: "codeWrong" });
});

test("five tries end a code, also when they come at once", async () => {
  const person = await phoneUser();
  const code = await askForCode(person.phone);
  await Promise.all(Array.from({ length: 5 }, () => resetWithCode(undefined, form({ phone: person.phone, code: wrong(code) }))));
  expect(await resetWithCode(undefined, form({ phone: person.phone, code }))).toMatchObject({ error: "codeWrong" });
});

test("two right answers at once use a code only once", async () => {
  const person = await phoneUser();
  const code = await askForCode(person.phone);
  const results = await Promise.allSettled([1, 2].map(() => resetWithCode(undefined, form({ phone: person.phone, code }))));
  expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  expect(await db.passwordResetToken.count({ where: { userId: person.id } })).toBe(1);
});

test("an old code and one replaced by a newer do not work", async () => {
  const person = await phoneUser();
  const first = await askForCode(person.phone);
  const second = await askForCode(person.phone);
  if (first !== second) expect(await resetWithCode(undefined, form({ phone: person.phone, code: first }))).toMatchObject({ error: "codeWrong" });
  await db.phoneCode.update({ where: { userId: person.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  expect(await resetWithCode(undefined, form({ phone: person.phone, code: second }))).toMatchObject({ error: "codeWrong" });
  await deleteExpiredCodes();
  expect(await db.phoneCode.count({ where: { userId: person.id } })).toBe(0);
});

test("an account with an email needs a number confirmed before, and an admin always uses email", async () => {
  const mistyped = await phoneUser({ email: true });
  expect(await resetWithCode(undefined, form({ phone: mistyped.phone, code: await askForCode(mistyped.phone) }))).toMatchObject({ error: "useEmail" });
  expect(await db.passwordResetToken.count({ where: { userId: mistyped.id } })).toBe(0);
  // Not confirmed on the way either
  expect((await user(mistyped.id)).phoneVerifiedAt).toBeNull();

  const confirmed = await phoneUser({ email: true, confirmed: true });
  await redirectOf(resetWithCode(undefined, form({ phone: confirmed.phone, code: await askForCode(confirmed.phone) })));

  const admin = await createAdmin();
  const phone = newNumber();
  await db.user.update({ where: { id: admin.id }, data: { phone, phoneVerifiedAt: new Date() } });
  expect(await resetWithCode(undefined, form({ phone, code: await askForCode(phone) }))).toMatchObject({ error: "useEmail" });
});

test("the owner confirms the number while logged in; a new number starts over", async () => {
  const person = await phoneUser({ email: true });
  await actAs(person);
  const code = await askForCode(person.phone);
  expect(await confirmPhone(undefined, form({ code: wrong(code) }))).toMatchObject({ error: "codeWrong" });
  expect(await redirectOf(confirmPhone(undefined, form({ code, next: "/en/jobs" })))).toBe("/en/jobs");
  expect((await user(person.id)).phoneVerifiedAt).not.toBeNull();

  const account = { name: person.name, email: person.email, currentPassword: PASSWORD };
  await updateAccount(undefined, form({ ...account, name: "Other Name", phone: person.phone }));
  expect((await user(person.id)).phoneVerifiedAt).not.toBeNull();

  await askForCode(person.phone);
  const phone = newNumber();
  expect(await updateAccount(undefined, form({ ...account, phone }))).toMatchObject({ saved: true });
  expect(await user(person.id)).toMatchObject({ phone, phoneVerifiedAt: null });
  expect(await db.phoneCode.count({ where: { userId: person.id } })).toBe(0);
});

test("signing up with a number leads to confirming it", async () => {
  await actAs(null);
  const phone = newNumber();
  const fields = { role: "SEEKER", name: "Test Person", phone, password: PASSWORD, acceptTerms: "on", next: "/en/jobs" };
  const address = await redirectOf(register(undefined, form(fields)));
  await db.user.delete({ where: { phone } });
  expect(address).toBe("/en/account/confirm-phone?next=%2Fen%2Fjobs");
});

test("other messages get no answer", async () => {
  const person = await phoneUser();
  const from = person.phone.slice(1);
  expect(await deliver(report(from, { text: "Salam" }))).toBe(200);
  await deliver(report(from, { sentAt: Date.now() - 11 * 60 * 1000 }));
  await deliver(report(from, { numberId: "another-number" }));
  await deliver(report(undefined));
  await db.user.update({ where: { id: person.id }, data: { blockedAt: new Date() } });
  await deliver(report(from));
  expect(sent).toEqual([]);

  await deliver(report(newNumber().slice(1)));
  expect(sent.map((m) => m.text)).toEqual([ready.noAccount]);
});

test("someone with a hidden number is asked to share it, and then gets the code there", async () => {
  const person = await phoneUser();
  await deliver(hiddenReport("AZ.1"));
  expect(sent).toEqual([{ to: "AZ.1", text: ready.shareNumber, asksNumber: true }]);
  expect(await db.phoneCode.count({ where: { userId: person.id } })).toBe(0);

  await deliver(hiddenReport("AZ.1", { shares: person.phone }));
  // To the number and not to the sender: a code never reaches anyone but the number's owner
  expect(sent[1].to).toBe(person.phone.slice(1));
  const code = /\b\d{6}\b/.exec(sent[1].text)![0];
  expect(await redirectOf(resetWithCode(undefined, form({ phone: person.phone, code })))).toMatch(/^\/en\/reset-password\?token=/);
});

test("a contact card and other messages from a hidden number get no answer", async () => {
  const person = await phoneUser();
  await deliver(hiddenReport("AZ.2", { shares: person.phone, origin: "other" }));
  await deliver(hiddenReport("AZ.2", { text: "Salam" }));
  expect(sent).toEqual([]);
  expect(await db.phoneCode.count({ where: { userId: person.id } })).toBe(0);
});

test("a hidden number is asked five times an hour, and a shared number keeps its own limit", async () => {
  const person = await phoneUser();
  for (let i = 0; i < 7; i++) await deliver(hiddenReport("AZ.3"));
  expect(sent).toHaveLength(5);
  sent.length = 0;
  for (let i = 0; i < 7; i++) await deliver(hiddenReport(`AZ.4${i}`, { shares: person.phone }));
  expect(sent).toHaveLength(5);
});

test("a number from abroad hears that it has no account", async () => {
  await deliver(report("15551234567"));
  expect(sent).toEqual([{ to: "15551234567", text: ready.noAccount }]);
});

test("a message reported twice is answered once, and a number gets five codes an hour", async () => {
  const person = await phoneUser();
  const body = report(person.phone.slice(1));
  await deliver(body);
  await deliver(body);
  expect(sent).toHaveLength(1);
  for (let i = 0; i < 6; i++) await deliver(report(person.phone.slice(1)));
  expect(sent).toHaveLength(5);
});

test("a refused answer is logged without the number or the code", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  metaAnswers = 400;
  const person = await phoneUser();
  const code = await askForCode(person.phone);
  const logged = JSON.stringify(log.mock.calls);
  log.mockRestore();
  expect(logged).toContain("131047");
  expect(logged).not.toContain(code);
  expect(logged).not.toContain(person.phone.slice(1));
});

test("a deleted account keeps no code and no confirmation", async () => {
  const person = await phoneUser({ confirmed: true });
  await askForCode(person.phone);
  await softDeleteUser(person.id);
  expect(await db.phoneCode.count({ where: { userId: person.id } })).toBe(0);
  expect(await user(person.id)).toMatchObject({ phone: null, phoneVerifiedAt: null });
});

test("a reset link from a code ends when the number changes", async () => {
  const person = await phoneUser({ email: true, confirmed: true });
  const token = tokenOf(await redirectOf(resetWithCode(undefined, form({ phone: person.phone, code: await askForCode(person.phone) }))));
  await actAs(person);
  await updateAccount(undefined, form({ name: person.name, email: person.email, phone: newNumber(), currentPassword: PASSWORD }));
  expect(await db.passwordResetToken.count({ where: { id: hashResetToken(token) } })).toBe(0);
});

test("the app gets our number, and sets a new password with a code", async () => {
  const { json } = await api.callApi("getConfig", configRoute);
  expect(json.whatsapp).toMatchObject({ number: expect.stringMatching(/^\+\d+$/), codeMinutes: 10, messages: { en: ready.message } });

  const person = await phoneUser();
  await api.tokenOf(person);
  const code = await askForCode(person.phone);
  const reset = (body: object) => api.callApi("resetPasswordWithCode", codeResetRoute, { body: { phone: person.phone, code, newPassword: "brand-new-1234", ...body } });
  // A password that is too short does not use the code up
  expect(await reset({ newPassword: "short" })).toMatchObject({ status: 422, fields: { newPassword: "passwordShort" } });
  expect(await reset({ code: "12" })).toMatchObject({ status: 422, fields: { code: "codeInvalid" } });
  expect(await reset({ phone: "" })).toMatchObject({ status: 422, fields: { phone: "whatsappInvalid" } });
  expect(await reset({ code: wrong(code) })).toMatchObject({ status: 422, fields: { code: "codeWrong" } });
  expect(await reset({ phone: newNumber() })).toMatchObject({ status: 422, fields: { code: "codeWrong" } });
  expect(await reset({ code: `${code.slice(0, 3)} ${code.slice(3)}` })).toMatchObject({ status: 204 });
  expect((await user(person.id)).passwordHash).not.toBe(person.passwordHash);
  expect(await db.session.count({ where: { userId: person.id } })).toBe(0);
  expect(await reset({})).toMatchObject({ status: 422, fields: { code: "codeWrong" } });

  const withEmail = await phoneUser({ email: true });
  expect(await reset({ phone: withEmail.phone, code: await askForCode(withEmail.phone) })).toMatchObject({ status: 409, fields: { form: "useEmail" } });
});

test("the app saves a WhatsApp number from abroad and confirms it", async () => {
  const person = await phoneUser({ email: true });
  const token = await api.tokenOf(person);
  const number = `+9053${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`;
  const save = (body: object) => api.callApi("setWhatsapp", whatsappRoute, { token, body: { number, shown: false, ...body } });
  expect(await save({})).toMatchObject({ status: 422, fields: { currentPassword: "currentPasswordRequired" } });
  const taken = await phoneUser();
  expect(await save({ number: taken.phone, currentPassword: PASSWORD })).toMatchObject({ status: 409, fields: { number: "phoneTaken" } });
  expect(await save({ currentPassword: PASSWORD })).toMatchObject({ status: 200, json: { whatsappPhone: number, codeNumber: { number, confirmed: false }, socialLinks: { whatsapp: null } } });
  expect(await save({ shown: true })).toMatchObject({ status: 200, json: { socialLinks: { whatsapp: number.slice(1) } } });

  const code = await askForCode(number);
  const confirm = (typed: string) => api.callApi("confirmPhone", confirmRoute, { token, body: { code: typed } });
  expect(await confirm(wrong(code))).toMatchObject({ status: 422, fields: { code: "codeWrong" } });
  expect(await confirm(code)).toMatchObject({ status: 200, json: { codeNumber: { number, confirmed: true } } });
});
