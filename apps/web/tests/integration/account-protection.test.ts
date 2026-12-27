import type { WorkerProfileBody } from "@baito/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as resetRoute from "@/app/api/v1/auth/password-reset/route";
import * as meRoute from "@/app/api/v1/me/route";
import * as sessionsRoute from "@/app/api/v1/me/sessions/route";
import * as profileRoute from "@/app/api/v1/me/worker-profile/route";
import { updateAccount } from "@/lib/auth/account-actions";
import { login } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type { Email } from "@/lib/notification-email";
import { saveWorkerProfile } from "@/lib/worker-profile-actions";
import { createAdminResetLink, resetPassword } from "@/server/services/passwords";
import { LIMITS } from "@/server/services/rate-limit";
import { callApi, tokenOf } from "./api";
import { createAdmin, createEmployer, createSeeker, PASSWORD } from "./data";
import { actAs, afterResponse, form, redirectOf } from "./request";

// Nothing leaves the tests: emails end up in this list
const mail = vi.hoisted(() => ({ sent: [] as Email[], broken: false }));
vi.mock("@/lib/mailer", () => ({
  mailer: {
    configured: true,
    send: async (email: Email) => {
      if (mail.broken) throw new Error("The mail service is down");
      mail.sent.push(email);
    },
  },
}));

vi.setConfig({ testTimeout: 60_000 });

const WRONG = "yanlis1234";
let next = 1_000_000 + Math.floor(Math.random() * 8_000_000);
const newPhone = () => `+99455${++next}`;
const newEmail = () => `new-${Date.now()}-${++next}@integration.test`;
const change = (token: string, body: object) => callApi("updateMe", meRoute, { token, body });
const contactsOf = (user: { id: string }) => db.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true, phone: true } });
const answered = () => Promise.all(afterResponse);
const profile = (data: Partial<WorkerProfileBody>) => ({ name: "Test Person", primaryProfession: "waiter", district: "zaqatala", workTypes: ["PART_TIME"], visible: true, ...data });
const saveProfile = (token: string, data: Partial<WorkerProfileBody>) => callApi("saveWorkerProfile", profileRoute, { token, body: profile(data) });
const profileForm = (data: Record<string, string>) => form({ name: "Test Person", primaryProfession: "waiter", district: "zaqatala", workTypes: "PART_TIME", expectedPayPeriod: "MONTH", workplace: "ONSITE", ...data });
const accountForm = (data: Record<string, string>) => updateAccount(undefined, form({ name: "Test Person", ...data }));
const linkToken = (link: string) => new URL(link).searchParams.get("token");

beforeEach(async () => {
  await answered();
  mail.sent = [];
  mail.broken = false;
});

describe("someone who has only the token", () => {
  it("cannot take over the account by changing the email and resetting the password", async () => {
    const seeker = await createSeeker();
    const token = await tokenOf(seeker);
    const theirs = newEmail();
    expect(await change(token, { email: theirs })).toMatchObject({ status: 422, code: "VALIDATION", fields: { currentPassword: "currentPasswordRequired" } });
    expect((await callApi("requestPasswordReset", resetRoute, { body: { email: theirs } })).status).toBe(204);
    await answered();
    expect(mail.sent).toEqual([]);
    expect(await db.passwordResetToken.count({ where: { userId: seeker.id } })).toBe(0);
    expect(await contactsOf(seeker)).toEqual({ email: seeker.email, phone: null });
    expect((await callApi("login", loginRoute, { body: { identifier: seeker.email, password: PASSWORD } })).status).toBe(200);
  });

  it("cannot add, change or remove a contact, on any path", async () => {
    const seeker = await createSeeker();
    const [token, phone] = [await tokenOf(seeker), newPhone()];
    const required = { status: 422, fields: { currentPassword: "currentPasswordRequired" } };
    expect(await change(token, { phone })).toMatchObject(required);
    expect(await saveProfile(token, { phone })).toMatchObject(required);
    await db.user.update({ where: { id: seeker.id }, data: { phone } });
    for (const body of [{ email: null }, { phone: null }, { phone: newPhone() }, { phone: newPhone(), currentPassword: "" }]) expect(await change(token, body)).toMatchObject(required);
    expect(await saveProfile(token, { phone: newPhone() })).toMatchObject(required);
    for (const body of [{ email: newEmail() }, { phone: null }]) {
      expect(await change(token, { ...body, currentPassword: WRONG })).toMatchObject({ status: 422, fields: { currentPassword: "currentPasswordWrong" } });
    }
    expect(await saveProfile(token, { phone: newPhone(), currentPassword: WRONG })).toMatchObject({ status: 422, fields: { currentPassword: "currentPasswordWrong" } });

    await actAs(seeker);
    const other = newPhone();
    expect(await accountForm({ email: seeker.email, phone: other })).toEqual({ errors: { currentPassword: "currentPasswordRequired" }, values: { name: "Test Person", email: seeker.email, phone: other } });
    expect(await accountForm({ email: seeker.email, phone: "" })).toMatchObject({ errors: { currentPassword: "currentPasswordRequired" } });
    expect(await saveWorkerProfile(undefined, profileForm({ phone: other }))).toMatchObject({ errors: { currentPassword: "currentPasswordRequired" }, values: { phone: other } });
    expect(await contactsOf(seeker)).toEqual({ email: seeker.email, phone });
    expect(await db.workerProfile.count({ where: { userId: seeker.id } })).toBe(0);
  });

  it("does not learn which contacts are registered, and cannot guess the password without end", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const token = await tokenOf(seeker);
    expect((await change(token, { email: other.email })).fields).toEqual({ currentPassword: "currentPasswordRequired" });
    const guesses = [];
    for (let i = 0; i < LIMITS.currentPassword.max; i++) guesses.push((await change(token, { email: other.email, currentPassword: WRONG })).fields);
    expect(new Set(guesses.map((fields) => JSON.stringify(fields)))).toEqual(new Set([JSON.stringify({ currentPassword: "currentPasswordWrong" })]));
    expect(await change(token, { email: newEmail(), currentPassword: PASSWORD })).toMatchObject({ status: 429, fields: { form: "tooManyAttempts" } });
    await actAs(seeker);
    expect(await accountForm({ email: newEmail(), phone: "", currentPassword: PASSWORD })).toMatchObject({ errors: { currentPassword: "tooManyAttempts" } });
    expect(await saveWorkerProfile(undefined, profileForm({ phone: newPhone(), currentPassword: PASSWORD }))).toMatchObject({ errors: { currentPassword: "tooManyAttempts" } });
  });
});

describe("the owner", () => {
  it("changes contacts with the current password, on every path", async () => {
    const seeker = await createSeeker();
    const token = await tokenOf(seeker);
    const [email, first, second, third] = [newEmail(), newPhone(), newPhone(), newPhone()];
    expect(await change(token, { email, currentPassword: PASSWORD })).toMatchObject({ status: 200, json: { email } });
    expect(await saveProfile(token, { phone: first, currentPassword: PASSWORD })).toMatchObject({ status: 200, json: { phone: first } });
    await actAs(seeker);
    expect(await accountForm({ email, phone: second, currentPassword: PASSWORD })).toEqual({ errors: {}, values: { name: "Test Person", email, phone: second }, saved: true });
    expect(await saveWorkerProfile(undefined, profileForm({ phone: third, currentPassword: PASSWORD }))).toMatchObject({ errors: {}, saved: true });
    expect(await contactsOf(seeker)).toEqual({ email, phone: third });
  });

  it("is not asked for it when the contacts stay the same, however they are written", async () => {
    const seeker = await createSeeker();
    const phone = newPhone();
    await db.user.update({ where: { id: seeker.id }, data: { phone } });
    const token = await tokenOf(seeker);
    const typed = `0${phone.slice(4, 6)} ${phone.slice(6, 9)} ${phone.slice(9)}`;
    for (const body of [{ name: "Yeni Ad" }, { socialLinks: { instagram: "baito" } }, { email: seeker.email.toUpperCase(), phone: typed }, { email: seeker.email, currentPassword: WRONG }]) {
      expect((await change(token, body)).status).toBe(200);
    }
    expect((await saveProfile(token, { phone: typed, bio: "Hello" })).status).toBe(200);
    await actAs(seeker);
    expect(await accountForm({ email: seeker.email, phone: typed })).toMatchObject({ errors: {}, saved: true });
    expect(await saveWorkerProfile(undefined, profileForm({ phone: typed }))).toMatchObject({ errors: {}, saved: true });
    await answered();
    expect(mail.sent).toEqual([]);
  });

  it("never gets the password back from a form", async () => {
    await actAs(await createSeeker());
    for (const currentPassword of [WRONG, PASSWORD]) {
      expect(JSON.stringify(await saveWorkerProfile(undefined, profileForm({ phone: "12", currentPassword })))).not.toContain(currentPassword);
      expect(JSON.stringify(await saveWorkerProfile(undefined, profileForm({ phone: newPhone(), currentPassword })))).not.toContain(currentPassword);
      expect(JSON.stringify(await accountForm({ email: newEmail(), phone: "", currentPassword }))).not.toContain(currentPassword);
    }
  });
});

describe("the notice to the old email", () => {
  it("says that the email was changed or removed, without the new one, in the user's language", async () => {
    const seeker = await createSeeker();
    const token = await tokenOf(seeker);
    const email = newEmail();
    expect((await change(token, { email, phone: newPhone(), currentPassword: PASSWORD, locale: "ru" })).status).toBe(200);
    await answered();
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: seeker.email, subject: expect.stringContaining("изменён") });
    expect(JSON.stringify(mail.sent)).not.toContain(email);

    await actAs(seeker);
    const { phone } = await contactsOf(seeker);
    expect(await accountForm({ email: "", phone: phone!, currentPassword: PASSWORD })).toMatchObject({ saved: true });
    await answered();
    expect(mail.sent.map(({ to }) => to)).toEqual([seeker.email, email]);

    // There is no old email to write to, and a new phone alone is no reason to
    expect((await change(token, { email: newEmail(), currentPassword: PASSWORD })).status).toBe(200);
    expect((await change(token, { phone: newPhone(), currentPassword: PASSWORD })).status).toBe(200);
    await answered();
    expect(mail.sent).toHaveLength(2);
  });

  it("is not sent for a refused change, and a failed one does not undo the change", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const token = await tokenOf(seeker);
    expect(await change(token, { email: other.email, currentPassword: PASSWORD })).toMatchObject({ status: 409, fields: { email: "emailTaken" } });
    await answered();
    expect(mail.sent).toEqual([]);

    mail.broken = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const email = newEmail();
    expect((await change(token, { email, currentPassword: PASSWORD })).status).toBe(200);
    await answered();
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain("@");
    log.mockRestore();
    expect((await contactsOf(seeker)).email).toBe(email);
  });
});

describe("password reset links made before a change", () => {
  const emailedLink = async (email: string) => {
    await callApi("requestPasswordReset", resetRoute, { body: { email } });
    await answered();
    return linkToken(/https?:\S+/.exec(mail.sent.at(-1)!.text)![0]);
  };
  const adminLink = async (user: { id: string }) => {
    const admin = await createAdmin();
    const made = await createAdminResetLink({ ...admin, hasEmail: true, phone: "none", sessionId: "none" }, user.id, "az");
    if (!made.ok) throw new Error(made.code);
    return linkToken(made.data.link);
  };

  it("stop working when the email changes, also after it is changed back", async () => {
    const seeker = await createSeeker();
    const token = await tokenOf(seeker);
    const links = [await emailedLink(seeker.email), await adminLink(seeker)];
    expect((await change(token, { email: newEmail(), currentPassword: PASSWORD })).status).toBe(200);
    expect((await change(token, { email: seeker.email, currentPassword: PASSWORD })).status).toBe(200);
    for (const link of links) expect(await resetPassword(link, "yeni12345")).toMatchObject({ code: "NOT_FOUND" });
  });

  it("stop working when the phone changes, in the account and in the work profile", async () => {
    const seeker = await createSeeker();
    const token = await tokenOf(seeker);
    for (const save of [change, saveProfile]) {
      const link = await adminLink(seeker);
      expect((await save(token, { phone: newPhone(), currentPassword: PASSWORD })).status).toBe(200);
      expect(await resetPassword(link, "yeni12345")).toMatchObject({ code: "NOT_FOUND" });
    }
  });

  it("still work when something else is saved or a change is refused", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const token = await tokenOf(seeker);
    const link = await emailedLink(seeker.email);
    expect((await change(token, { name: "Yeni Ad", email: seeker.email })).status).toBe(200);
    expect((await change(token, { email: other.email, currentPassword: PASSWORD })).status).toBe(409);
    expect((await change(token, { email: newEmail() })).status).toBe(422);
    expect(await resetPassword(link, "yeni12345")).toMatchObject({ ok: true });
  });
});

describe("admins and the app's API", () => {
  const appLogin = (user: { email: string }, password = PASSWORD) => callApi("login", loginRoute, { body: { identifier: user.email, password } });

  it("cannot log in there, which only the right password reveals", async () => {
    const admin = await createAdmin();
    expect(await appLogin(admin)).toMatchObject({ status: 403, code: "FORBIDDEN", fields: { form: "adminsUseWebsite" } });
    const [wrong, unknown] = [await appLogin(admin, WRONG), await appLogin({ email: newEmail() }, WRONG)];
    for (const answer of [wrong, unknown]) expect(answer).toMatchObject({ status: 401, fields: { form: "invalidCredentials" } });
    expect(await db.session.count({ where: { userId: admin.id } })).toBe(0);
  });

  it("still log in on the website", async () => {
    const admin = await createAdmin();
    await actAs(null);
    expect(await redirectOf(login(undefined, form({ identifier: admin.email, password: PASSWORD })))).toBe("/en");
    expect(await getCurrentUser()).toMatchObject({ id: admin.id, role: "ADMIN" });
  });

  it("have no working tokens, also when they became an admin later", async () => {
    const user = await createEmployer();
    const token = await tokenOf(user);
    const answers = async () => Promise.all([callApi("getMe", meRoute, { token }), callApi("getSessions", sessionsRoute, { token })]);
    expect((await answers()).map(({ status }) => status)).toEqual([200, 200]);
    await db.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    for (const answer of await answers()) expect(answer).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    await actAs(user);
    expect(await getCurrentUser()).toMatchObject({ id: user.id });
  });
});
