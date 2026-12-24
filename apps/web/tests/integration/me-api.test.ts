import { describe, expect, it, vi } from "vitest";
import * as meRoute from "@/app/api/v1/me/route";
import * as passwordRoute from "@/app/api/v1/me/password/route";
import { changePassword, deleteAccount, updateAccount } from "@/lib/auth/account-actions";
import { db } from "@/lib/db";
import { LIMITS } from "@/server/services/rate-limit";
import { callApi, tokenOf } from "./api";
import { createEmployer, createResume, createSeeker, PASSWORD } from "./data";
import { actAs, form } from "./request";

vi.setConfig({ testTimeout: 30_000 });

const read = (token?: string) => callApi("getMe", meRoute, { token });
const change = (token: string | undefined, body: unknown) => callApi("updateMe", meRoute, { token, body });
const setPassword = (token: string | undefined, currentPassword: string, newPassword = "yeni12345") => callApi("changePassword", passwordRoute, { token, body: { currentPassword, newPassword } });
const WRONG = "yanlis1234";
let next = 1_000_000 + Math.floor(Math.random() * 8_000_000);
const newPhone = () => `+99450${++next}`;

describe("GET and PATCH /me", () => {
  it("give each user their own account", async () => {
    const [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
    const resume = await createResume(seeker);
    expect((await read(await tokenOf(seeker))).json).toMatchObject({ id: seeker.id, email: seeker.email, resume: { id: resume.id } });
    expect((await read(await tokenOf(employer))).json).toMatchObject({ id: employer.id, role: "EMPLOYER", resume: null, workerProfile: null });
    expect([(await read()).status, (await change(undefined, {})).status]).toEqual([401, 401]);
  });

  it("change only the fields sent", async () => {
    const seeker = await createSeeker();
    const token = await tokenOf(seeker);
    const phone = newPhone();
    expect((await change(token, { phone, currentPassword: PASSWORD, socialLinks: { instagram: "@baito", telegram: "t.me/baito_bot" } })).json).toMatchObject({
      name: seeker.name, email: seeker.email, phone, socialLinks: { instagram: "baito", telegram: "baito_bot", facebook: null },
    });
    expect((await change(token, { name: " Yeni  Ad ", socialLinks: { instagram: null } })).json).toMatchObject({ name: "Yeni Ad", phone, socialLinks: { instagram: null, telegram: "baito_bot" } });
    expect((await change(token, {})).json).toMatchObject({ name: "Yeni Ad", phone });
  });

  it("refuse contacts of someone else and links that cannot be read", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const token = await tokenOf(seeker);
    const phone = newPhone();
    await db.user.update({ where: { id: other.id }, data: { phone } });
    expect(await change(token, { email: other.email.toUpperCase(), currentPassword: PASSWORD })).toMatchObject({ status: 409, fields: { email: "emailTaken" } });
    expect(await change(token, { phone, currentPassword: PASSWORD })).toMatchObject({ status: 409, fields: { phone: "phoneTaken" } });
    expect(await change(token, { name: "Yeni Ad", socialLinks: { instagram: "https://evil.example/x" } })).toMatchObject({ status: 422, fields: { instagram: "socialInvalid" } });
    expect((await read(token)).json).toMatchObject({ name: seeker.name, email: seeker.email, phone: null });

    await actAs(seeker);
    expect(await updateAccount(undefined, form({ name: "Test Person", email: seeker.email, phone, currentPassword: PASSWORD }))).toMatchObject({ errors: { phone: "phoneTaken" } });
  });

  it("cannot be used to find out which contacts are registered", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const token = await tokenOf(seeker);
    // One after another: each right password starts the count of wrong ones over
    const guesses = [];
    for (let i = 0; i < LIMITS.contactChange.max + 2; i++) guesses.push(await change(token, { email: other.email, currentPassword: PASSWORD }));
    expect(guesses.filter(({ status }) => status === 409)).toHaveLength(LIMITS.contactChange.max);
    // A free one gives the same answer as a taken one
    expect(await change(token, { phone: newPhone(), currentPassword: PASSWORD })).toMatchObject({ status: 429, code: "RATE_LIMITED", fields: { form: "tooManyRequests" } });
    expect((await change(token, { name: "Yeni Ad", email: seeker.email, phone: null })).status).toBe(200);

    await actAs(seeker);
    expect(await updateAccount(undefined, form({ name: "Test Person", email: other.email, phone: "", currentPassword: PASSWORD }))).toMatchObject({ errors: { email: "tooManyRequests" } });
    expect(await updateAccount(undefined, form({ name: "Test Person", email: seeker.email, phone: newPhone(), currentPassword: PASSWORD }))).toMatchObject({ errors: { phone: "tooManyRequests" } });
    expect(await updateAccount(undefined, form({ name: "Test Person", email: seeker.email, phone: "" }))).toMatchObject({ saved: true });
  });

  it("always leave an email or a phone, also when both are removed at the same time", async () => {
    const seeker = await createSeeker();
    const token = await tokenOf(seeker);
    const refused = { status: 422, fields: { email: "contactRequired" } };
    expect(await change(token, { email: null, currentPassword: PASSWORD })).toMatchObject(refused);
    expect(await change(token, { email: null, phone: null })).toMatchObject(refused);
    for (let round = 0; round < 5; round++) {
      await db.user.update({ where: { id: seeker.id }, data: { email: seeker.email, phone: newPhone() } });
      const answers = await Promise.all([change(token, { email: null, currentPassword: PASSWORD }), change(token, { phone: null, currentPassword: PASSWORD })]);
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 422]);
    }
  });
});

describe("the current password", () => {
  it("is needed to change it, and other devices are logged out", async () => {
    const seeker = await createSeeker();
    const [token, other] = [await tokenOf(seeker), await tokenOf(seeker)];
    expect(await setPassword(token, WRONG)).toMatchObject({ status: 422, fields: { currentPassword: "currentPasswordWrong" } });
    expect(await setPassword(token, PASSWORD, "short")).toMatchObject({ status: 422, fields: { newPassword: "passwordShort" } });
    expect((await setPassword(token, PASSWORD)).status).toBe(204);
    expect([(await read(token)).status, (await read(other)).status]).toEqual([200, 401]);
  });

  it("cannot be guessed: app and website share one limit, for each user", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const token = await tokenOf(seeker);
    const guesses = await Promise.all(Array.from({ length: LIMITS.currentPassword.max + 3 }, () => setPassword(token, WRONG)));
    expect(guesses.filter(({ status }) => status === 422)).toHaveLength(LIMITS.currentPassword.max);
    expect(await setPassword(token, PASSWORD)).toMatchObject({ status: 429, code: "RATE_LIMITED", fields: { form: "tooManyAttempts" } });

    await actAs(seeker);
    expect(await changePassword(undefined, form({ currentPassword: PASSWORD, newPassword: "yeni12345" }))).toEqual({ errors: { currentPassword: "tooManyAttempts" }, values: {} });
    expect(await deleteAccount(undefined, form({ confirm: "on", password: PASSWORD }))).toEqual({ errors: { form: "tooManyAttempts" }, values: {} });
    expect((await db.user.findUniqueOrThrow({ where: { id: seeker.id } })).deletedAt).toBeNull();
    expect((await setPassword(await tokenOf(other), PASSWORD)).status).toBe(204);
  });

  it("starts the count over when it is right", async () => {
    const seeker = await createSeeker();
    const token = await tokenOf(seeker);
    for (let i = 0; i < LIMITS.currentPassword.max - 1; i++) await setPassword(token, WRONG);
    expect((await setPassword(token, PASSWORD)).status).toBe(204);
    expect((await setPassword(token, WRONG)).status).toBe(422);
  });
});
