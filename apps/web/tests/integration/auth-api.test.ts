import { createHash, randomUUID } from "node:crypto";
import { endpoints, errorResponseSchema, type EndpointKey } from "@baito/contracts";
import bcrypt from "bcryptjs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import * as missing from "@/app/api/v1/[[...missing]]/route";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as logoutRoute from "@/app/api/v1/auth/logout/route";
import * as resetRoute from "@/app/api/v1/auth/password-reset/route";
import * as registerRoute from "@/app/api/v1/auth/register/route";
import * as configRoute from "@/app/api/v1/config/route";
import * as locationsRoute from "@/app/api/v1/districts/[slug]/locations/route";
import * as sessionsRoute from "@/app/api/v1/me/sessions/route";
import * as sessionRoute from "@/app/api/v1/me/sessions/[id]/route";
import { changePassword, resetPassword } from "@/server/services/passwords";
import { LIMITS } from "@/server/services/rate-limit";
import { createSession, getViewerByToken } from "@/server/services/sessions";
import { cookieJar } from "./request";

const later = vi.hoisted(() => [] as (() => Promise<void>)[]);
// Only what Next.js provides around a request is replaced
vi.mock("server-only", () => ({}));
vi.mock("next/root-params", () => ({ lang: async () => "az" }));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), connection: async () => {}, after: (task: () => Promise<void>) => void later.push(task) }));

// Dozens of password checks take a while on a busy computer
vi.setConfig({ testTimeout: 60_000 });

const DAY = 24 * 60 * 60 * 1000;
const PASSWORD = "parol1234";
const run = randomUUID().slice(0, 8);
let counter = 0;
const newEmail = () => `api-${run}-${++counter}@example.az`;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

type Handler = (request: Request, context: { params: Promise<unknown> }) => Promise<Response>;
type Call = { body?: unknown; token?: string; headers?: Record<string, string>; params?: Record<string, string>; ip?: string };

async function call(handler: Handler, { body, token, headers = {}, params = {}, ip }: Call = {}, method = "POST") {
  const request = new Request("http://test/api/v1/x", {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(ip ? { "x-test-ip": ip } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await handler(request, { params: Promise.resolve(params) });
  const text = await response.text();
  return { status: response.status, headers: response.headers, json: text ? JSON.parse(text) : null };
}

/** The error of an answer, after checking that it has the contract's shape */
function errorOf({ json, headers }: Awaited<ReturnType<typeof call>>) {
  expect(errorResponseSchema.parse(json)).toEqual(json);
  expect(headers.get("cache-control")).toBe("no-store");
  const { code, fields } = json.error;
  return { code, fields };
}

const matchesContract = (key: EndpointKey, json: unknown) => expect(endpoints[key].response!.parse(json)).toEqual(json);

async function newUser(extra: object = {}) {
  const email = newEmail();
  const answer = await call(registerRoute.POST, { body: { name: "Test İstifadəçi", email, password: PASSWORD, acceptTerms: true, deviceName: " iPhone\u0000 15 ", ...extra } });
  expect(answer.status).toBe(201);
  return { email, id: answer.json.user.id as string, token: answer.json.token as string, json: answer.json };
}
const login = (identifier: string, password = PASSWORD, rest: Call = {}) => call(loginRoute.POST, { body: { identifier, password }, ...rest });
const sessions = (token?: string, headers?: Record<string, string>) => call(sessionsRoute.GET, { token, headers }, "GET");

beforeEach(async () => {
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("CLIENT_IP_HEADER", "x-test-ip");
  later.length = 0;
  await db.rateLimit.deleteMany();
});
afterAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: `api-${run}-` } } });
  await db.rateLimit.deleteMany();
  await db.$disconnect();
});

describe("register and login", () => {
  it("answer as in the contract, with a mobile session of 90 days", async () => {
    const { email, id, token, json } = await newUser();
    matchesContract("register", json);
    const row = await db.session.findUniqueOrThrow({ where: { id: hash(token) } });
    expect(row).toMatchObject({ userId: id, kind: "MOBILE", deviceName: "iPhone 15" });
    expect(Math.round((row.expiresAt.getTime() - Date.now()) / DAY)).toBe(90);

    const answer = await login(email.toUpperCase());
    expect(answer.status).toBe(200);
    expect(answer.headers.get("cache-control")).toBe("no-store");
    expect(answer.headers.has("set-cookie")).toBe(false);
    matchesContract("login", answer.json);
  });

  it("returns the whole work profile", async () => {
    const { email, id } = await newUser();
    const district = await db.district.findUniqueOrThrow({ where: { slug: "zaqatala" }, select: { slug: true, locations: { take: 1 } } });
    await db.workerProfile.create({
      data: { userId: id, primaryProfession: "waiter", district: district.slug, locationId: district.locations[0].id, workTypes: ["ONE_DAY"], availableDays: ["SAT"], availableFrom: new Date("2026-12-31T20:00:00Z"), expectedPay: 3.5, expectedPayPeriod: "HOUR" },
    });
    const { json } = await login(email);
    matchesContract("login", json);
    expect(json.user.workerProfile).toMatchObject({ availableFrom: "2027-01-01", expectedPay: { amount: 3.5, period: "HOUR" }, place: { district: "zaqatala", name: district.locations[0].name } });
  });

  it("creates an employer's company and names every duplicate", async () => {
    const companyName = `Şirkət ${run}`;
    const { email } = await newUser({ role: "EMPLOYER", companyName });
    const again = await call(registerRoute.POST, { body: { role: "EMPLOYER", name: "Başqa Adam", email, companyName: companyName.toUpperCase(), password: PASSWORD, acceptTerms: true } });
    expect(again.status).toBe(409);
    expect(errorOf(again)).toEqual({ code: "CONFLICT", fields: { email: "emailTaken", companyName: "companyNameTaken" } });
  });

  it("gives field errors for invalid input", async () => {
    const answer = await call(registerRoute.POST, { body: { name: "A1", phone: "12", password: "short" } });
    expect(answer.status).toBe(422);
    expect(errorOf(answer)).toEqual({ code: "VALIDATION", fields: { name: "nameInvalid", phone: "phoneInvalid", password: "passwordShort", acceptTerms: "termsRequired" } });
  });
});

describe("no account enumeration", () => {
  it("logging in answers the same for a wrong password, an unknown account and a deleted one", async () => {
    const { email, id } = await newUser();
    const wrong = await login(email, "yanlis1234");
    const unknown = await login(newEmail(), "yanlis1234");
    const strange = await login("a\u0000@example.az", "yanlis1234");
    await db.user.update({ where: { id }, data: { deletedAt: new Date() } });
    const deleted = await login(email);
    for (const answer of [wrong, unknown, strange, deleted]) {
      expect(answer.status).toBe(401);
      expect(errorOf(answer)).toEqual({ code: "UNAUTHENTICATED", fields: { form: "invalidCredentials" } });
    }
  });

  it("compares a password hash for an unknown account too", async () => {
    const { email } = await newUser();
    const compare = vi.spyOn(bcrypt, "compare");
    await login(email, "yanlis1234");
    await login(newEmail(), "yanlis1234");
    const hashes = compare.mock.calls.map(([, stored]) => stored);
    compare.mockRestore();
    // The same work factor, so both take equally long
    expect(hashes).toHaveLength(2);
    expect(hashes.map((stored) => bcrypt.getRounds(stored))).toEqual([10, 10]);
  });

  it("a password reset answers before looking the account up, and makes a link only for a real one", async () => {
    const { email, id } = await newUser();
    const known = await call(resetRoute.POST, { body: { email } });
    const unknown = await call(resetRoute.POST, { body: { email: newEmail() } });
    expect([known.status, unknown.status, known.json, unknown.json]).toEqual([204, 204, null, null]);
    expect(await db.passwordResetToken.count({ where: { userId: id } })).toBe(0);
    await Promise.all(later.map((task) => task()));
    expect(await db.passwordResetToken.count({ where: { userId: id } })).toBe(1);
  });
});

describe("who is asking", () => {
  it("ignores cookies: a cookie alone gives 401", async () => {
    const { id } = await newUser();
    const web = await createSession(id, { kind: "WEB" });
    cookieJar.set("baito_session", web.token);
    const answer = await sessions(undefined, { Cookie: `baito_session=${web.token}` });
    expect(answer.status).toBe(401);
    expect(errorOf(answer)).toEqual({ code: "UNAUTHENTICATED", fields: undefined });
  });

  it("keeps website and app tokens apart", async () => {
    const { id, token } = await newUser();
    const web = await createSession(id, { kind: "WEB" });
    expect((await sessions(web.token)).status).toBe(401);
    expect(await getViewerByToken(token, "WEB")).toBeNull();
    expect(await getViewerByToken(web.token, "WEB")).toMatchObject({ id });
  });

  it("refuses missing, wrong and ended tokens", async () => {
    const { token } = await newUser();
    expect((await sessions(token)).status).toBe(200);
    await db.session.update({ where: { id: hash(token) }, data: { expiresAt: new Date() } });
    for (const bad of [undefined, "x", hash(token), token]) expect((await sessions(bad)).status).toBe(401);
  });

  it("shuts out a blocked or deleted user at once, even with the session still there", async () => {
    const { id, email, token } = await newUser();
    await db.user.update({ where: { id }, data: { blockedAt: new Date() } });
    expect((await sessions(token)).status).toBe(401);
    const blocked = await login(email);
    expect(blocked.status).toBe(403);
    expect(errorOf(blocked)).toEqual({ code: "FORBIDDEN", fields: { form: "blocked" } });
    await db.user.update({ where: { id }, data: { blockedAt: null, deletedAt: new Date() } });
    expect((await sessions(token)).status).toBe(401);
  });
});

describe("sessions", () => {
  it("lists the user's own devices and marks the current one", async () => {
    const { id, email, token } = await newUser();
    await createSession(id, { kind: "WEB" });
    await login(email);
    const { json } = await sessions(token);
    matchesContract("getSessions", json);
    expect(json.items).toHaveLength(3);
    expect(json.items.filter((s: { current: boolean }) => s.current)).toMatchObject([{ id: hash(token), deviceName: "iPhone 15" }]);
  });

  it("cannot log out another user's device", async () => {
    const [mine, other] = [await newUser(), await newUser()];
    const remove = (id: string) => call(sessionRoute.DELETE, { token: mine.token, params: { id } }, "DELETE");
    const answer = await remove(hash(other.token));
    expect(answer.status).toBe(404);
    expect(errorOf(answer).code).toBe("NOT_FOUND");
    expect((await sessions(other.token)).status).toBe(200);
    expect((await remove("\u0000")).status).toBe(404);
    expect((await remove(hash(mine.token))).status).toBe(204);
    expect((await sessions(mine.token)).status).toBe(401);
  });

  it("logging out ends the session and its push address", async () => {
    const { id, token } = await newUser();
    await db.devicePushToken.create({ data: { token: `ExponentPushToken[${run}]`, userId: id, sessionId: hash(token), platform: "IOS", locale: "az" } });
    expect((await call(logoutRoute.POST, { token })).status).toBe(204);
    expect((await sessions(token)).status).toBe(401);
    expect(await db.devicePushToken.count({ where: { userId: id } })).toBe(0);
  });

  it("moves the end of an app session at most once a day, and never of a website session", async () => {
    const { id, token } = await newUser();
    const web = await createSession(id, { kind: "WEB" });
    const expiresAt = new Date(Date.now() + 10 * DAY);
    const read = (t: string) => db.session.findUniqueOrThrow({ where: { id: hash(t) } });
    await db.session.updateMany({ where: { userId: id }, data: { expiresAt, lastUsedAt: new Date(Date.now() - DAY + 60_000) } });
    await getViewerByToken(token, "MOBILE");
    expect((await read(token)).expiresAt).toEqual(expiresAt);

    await db.session.updateMany({ where: { userId: id }, data: { lastUsedAt: new Date(Date.now() - DAY - 60_000) } });
    await getViewerByToken(token, "MOBILE");
    await getViewerByToken(web.token, "WEB");
    expect(Math.round(((await read(token)).expiresAt.getTime() - Date.now()) / DAY)).toBe(90);
    expect((await read(web.token)).expiresAt).toEqual(expiresAt);
    for (const t of [token, web.token]) expect(Date.now() - (await read(t)).lastUsedAt.getTime()).toBeLessThan(60_000);
  });

  it("changing the password keeps only the current session", async () => {
    const { email, token } = await newUser();
    const other = (await login(email)).json.token;
    const viewer = (await getViewerByToken(token, "MOBILE"))!;
    expect(await changePassword(viewer, { currentPassword: "yanlis1234", newPassword: "yeni12345" })).toMatchObject({ ok: false, fields: { currentPassword: "currentPasswordWrong" } });
    expect(await changePassword(viewer, { currentPassword: PASSWORD, newPassword: "yeni12345" })).toMatchObject({ ok: true });
    expect([(await sessions(token)).status, (await sessions(other)).status, (await login(email)).status, (await login(email, "yeni12345")).status]).toEqual([200, 401, 401, 200]);
  });
});

describe("limits", () => {
  it("refuse an account after too many failed logins, known or not, even with the right password", async () => {
    const { email } = await newUser();
    for (const identifier of [email, newEmail()]) {
      // At the same time: counting must not let parallel guesses through
      const answers = await Promise.all(Array.from({ length: LIMITS.loginAccount.max + 5 }, () => login(identifier, "yanlis1234")));
      expect(answers.filter((a) => a.status === 401)).toHaveLength(LIMITS.loginAccount.max);
      const refused = await login(identifier);
      expect(refused.status).toBe(429);
      expect(errorOf(refused)).toEqual({ code: "RATE_LIMITED", fields: { form: "tooManyAttempts" } });
      expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(800);
      expect(Number(refused.headers.get("retry-after"))).toBeLessThanOrEqual(900);
    }
    // The window is over: allowed again, and the finished windows of others are cleaned up
    await db.rateLimit.updateMany({ data: { resetAt: new Date(Date.now() - 1000) } });
    expect((await login(email)).status).toBe(200);
    await login(newEmail(), "yanlis1234");
    expect(await db.rateLimit.count({ where: { resetAt: { lt: new Date() } } })).toBe(0);
  });

  it("start over after a successful login or a password reset", async () => {
    const { email, id } = await newUser();
    const failTimes = async (n: number) => { for (let i = 0; i < n; i++) await login(email, "yanlis1234"); };
    await failTimes(LIMITS.loginAccount.max - 1);
    expect((await login(email)).status).toBe(200);
    await failTimes(LIMITS.loginAccount.max);
    expect((await login(email)).status).toBe(429);
    const token = "a".repeat(43);
    await db.passwordResetToken.create({ data: { id: hash(token), userId: id, email, expiresAt: new Date(Date.now() + DAY) } });
    expect(await resetPassword(token, "yeni12345")).toMatchObject({ ok: true });
    expect(await resetPassword(token, "yeni12345")).toMatchObject({ ok: false });
    expect((await login(email, "yeni12345")).status).toBe(200);
  });

  /** Sets the count of every open window to its limit */
  const useUp = (max: number) => db.rateLimit.updateMany({ data: { count: max } });

  it("refuse an IP address without touching the account's own limit", async () => {
    const { email } = await newUser();
    await login(newEmail(), "yanlis1234", { ip: "198.51.100.1" });
    await useUp(LIMITS.loginIp.max);
    expect((await login(email, PASSWORD, { ip: "198.51.100.1" })).status).toBe(429);
    expect((await login(email, PASSWORD, { ip: "198.51.100.2" })).status).toBe(200);
  });

  it("do not count successful logins against a shared IP address", async () => {
    const { email } = await newUser();
    await db.rateLimit.deleteMany();
    for (let i = 0; i < 3; i++) await login(email, PASSWORD, { ip: "198.51.100.3" });
    expect(await db.rateLimit.findMany({ select: { count: true } })).toEqual([{ count: 0 }]);
  });

  it("cover signing up, per address and per account, before duplicates are told", async () => {
    const { email } = await newUser();
    const signUp = (address: string, ip: string) => call(registerRoute.POST, { ip, body: { name: "Test Adam", email: address, password: PASSWORD, acceptTerms: true } });
    await useUp(LIMITS.registerAccount.max);
    const account = await signUp(email, "198.51.100.4");
    expect(errorOf(account)).toEqual({ code: "RATE_LIMITED", fields: { form: "tooManyRequests" } });
    await useUp(LIMITS.registerIp.max);
    expect((await signUp(newEmail(), "198.51.100.4")).status).toBe(429);
  });

  it("cover password resets the same way for known and unknown emails", async () => {
    const { email } = await newUser();
    for (const address of [email, newEmail()]) {
      for (let i = 0; i < LIMITS.resetAccount.max; i++) expect((await call(resetRoute.POST, { body: { email: address } })).status).toBe(204);
      const refused = await call(resetRoute.POST, { body: { email: address } });
      expect(errorOf(refused)).toEqual({ code: "RATE_LIMITED", fields: { form: "tooManyRequests" } });
    }
  });

  it("store no email, phone or IP address", async () => {
    await login("tanis@example.az", "yanlis1234", { ip: "198.51.100.5" });
    const keys = (await db.rateLimit.findMany()).map((r) => r.key).join();
    expect(keys).toMatch(/^login\w+:[0-9a-f]{64},login\w+:[0-9a-f]{64}$/);
  });
});

describe("public endpoints and plumbing", () => {
  it("config and places match the contract and may be cached", async () => {
    const config = await call(configRoute.GET, {}, "GET");
    matchesContract("getConfig", config.json);
    expect(config.json.districts).toHaveLength(75);
    expect(config.headers.get("cache-control")).toContain("public");
    const places = await call(locationsRoute.GET, { params: { slug: "zaqatala" } }, "GET");
    matchesContract("getLocations", places.json);
    expect(places.json.items.length).toBeGreaterThan(10);
    expect((await call(locationsRoute.GET, { params: { slug: "tokyo" } }, "GET")).status).toBe(404);
  });

  it("asks old app versions to update, except on /config", async () => {
    const old = { "X-App-Version": "0.9.0", "X-App-Platform": "ios" };
    const answer = await call(locationsRoute.GET, { headers: old, params: { slug: "zaqatala" } }, "GET");
    expect(answer.status).toBe(426);
    expect(errorOf(answer).code).toBe("UPDATE_REQUIRED");
    expect((await call(configRoute.GET, { headers: old }, "GET")).status).toBe(200);
  });

  it("answers 404 in JSON for unknown addresses and methods", async () => {
    for (const handler of [missing.GET, missing.DELETE, loginRoute.GET]) {
      const answer = await call(handler, {}, "GET");
      expect(answer.status).toBe(404);
      expect(errorOf(answer).code).toBe("NOT_FOUND");
    }
  });

  it("logs an unexpected error without what was sent", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = vi.spyOn(db.user, "findUnique").mockImplementation(() => { throw Object.assign(new Error(`where ${PASSWORD}`), { name: "PrismaClientValidationError" }); });
    const answer = await login("tanis@example.az", PASSWORD, { headers: { "X-Position": "41.634,46.643" } });
    broken.mockRestore();
    expect(answer.status).toBe(500);
    const written = log.mock.calls.flat().join(" ");
    log.mockRestore();
    expect(written).toContain(answer.json.error.requestId);
    for (const secret of [PASSWORD, "tanis@", "41.634"]) expect(written).not.toContain(secret);
  });
});
