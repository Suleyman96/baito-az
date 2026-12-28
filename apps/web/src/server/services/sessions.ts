import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Sessions } from "@baito/contracts";
import type { SessionKind } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { cleanText, squeezeSpaces } from "@/lib/validation-rules";
import { fail, ok, type Result, type Viewer } from "./result";

const DAY = 24 * 60 * 60 * 1000;
const LIFETIME_DAYS: Record<SessionKind, number> = { WEB: 30, MOBILE: 90 };
const MAX_DEVICE_NAME = 100;

/** A login: `token` goes to the client once, the database keeps only its hash */
export type NewSession = { token: string; expiresAt: Date };
/** Where the user logs in from. The website keeps the token in a cookie, the app sends it as a Bearer token */
export type Device = { kind: SessionKind; name?: string | null };

// Only the hash is stored, so a leaked database copy cannot be used to log in
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const isTokenShaped = (token: string) => /^[A-Za-z0-9_-]{43}$/.test(token);

const cleanDeviceName = (name: string | null | undefined) => squeezeSpaces(cleanText(name ?? "")).slice(0, MAX_DEVICE_NAME) || null;

/** A new token and the row to store for it, so an account and its first session can be created together */
export function newSession({ kind, name }: Device, now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + LIFETIME_DAYS[kind] * DAY);
  return { session: { token, expiresAt } satisfies NewSession, row: { id: hashToken(token), kind, deviceName: cleanDeviceName(name), lastUsedAt: now, expiresAt } };
}

export async function createSession(userId: string, device: Device): Promise<NewSession> {
  const now = new Date();
  const { session, row } = newSession(device, now);
  await db.$transaction([
    // Ended sessions are of no use; removing them keeps the table small
    db.session.deleteMany({ where: { userId, expiresAt: { lte: now } } }),
    db.session.create({ data: { ...row, userId } }),
  ]);
  return session;
}

/**
 * The user this token belongs to, or null when it is unknown, ended, or the user is blocked or deleted. A token
 * works only for the kind of client it was made for, and an app's token never for an admin. Using it is noted at most once a day, which for the app
 * also moves the end of the session.
 */
export async function getViewerByToken(token: string | undefined, kind: SessionKind): Promise<Viewer | null> {
  if (!token || !isTokenShaped(token)) return null;
  const session = await db.session.findUnique({
    where: { id: hashToken(token), kind },
    include: { user: { select: { id: true, name: true, role: true, blockedAt: true, deletedAt: true, avatarId: true, email: true, phone: true, phoneVerifiedAt: true, whatsappPhone: true, whatsappVerifiedAt: true } } },
  });
  const now = new Date();
  // Blocking and deleting also remove the sessions; the check covers one that was being created meanwhile
  if (!session || session.expiresAt <= now || session.user.blockedAt || session.user.deletedAt) return null;
  // Admins cannot log in to the app; this one became an admin afterwards
  if (kind === "MOBILE" && session.user.role === "ADMIN") return null;

  const dayAgo = new Date(now.getTime() - DAY);
  if (session.lastUsedAt <= dayAgo) {
    await db.session.updateMany({
      where: { id: session.id, lastUsedAt: { lte: dayAgo } },
      data: { lastUsedAt: now, ...(kind === "MOBILE" ? { expiresAt: new Date(now.getTime() + LIFETIME_DAYS.MOBILE * DAY) } : {}) },
    });
  }
  const { id, name, role, avatarId, email, phone, phoneVerifiedAt, whatsappPhone, whatsappVerifiedAt } = session.user;
  return { id, name, role, avatarId, hasEmail: !!email, phone: !phone && !whatsappPhone ? "none" : phoneVerifiedAt || whatsappVerifiedAt ? "confirmed" : "unconfirmed", sessionId: session.id };
}

/** Logs out the device with this token. Its push token goes with it */
export async function endSessionByToken(token: string) {
  await db.session.deleteMany({ where: { id: hashToken(token) } });
}

/** Where the user is logged in, last used first. */
export async function listSessions(viewer: Viewer): Promise<Result<Sessions>> {
  const sessions = await db.session.findMany({
    where: { userId: viewer.id, expiresAt: { gt: new Date() } },
    orderBy: [{ lastUsedAt: "desc" }, { createdAt: "desc" }],
    select: { id: true, kind: true, deviceName: true, createdAt: true, lastUsedAt: true },
  });
  return ok({
    items: sessions.map(({ createdAt, lastUsedAt, ...session }) => ({
      ...session,
      createdAt: createdAt.toISOString(),
      lastUsedAt: lastUsedAt.toISOString(),
      current: session.id === viewer.sessionId,
    })),
  });
}

/** Logs out one of the user's own devices. Someone else's session looks the same as one that does not exist. */
export async function endSession(viewer: Viewer, sessionId: string): Promise<Result<null>> {
  const { count } = await db.session.deleteMany({ where: { id: sessionId, userId: viewer.id } });
  return count > 0 ? ok(null) : fail("NOT_FOUND");
}
