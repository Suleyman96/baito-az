import "server-only";
import type { AuthSession } from "@baito/contracts";
import type { LoggedIn } from "@/server/services/auth";
import { getMe } from "@/server/services/me";
import { ok, type Result } from "@/server/services/result";

/** The answer to signing up and logging in: the token, shown only this once, and the account. */
export async function toAuthSession(result: Result<LoggedIn>): Promise<Result<AuthSession>> {
  if (!result.ok) return result;
  const { userId, session } = result.data;
  return ok({ token: session.token, expiresAt: session.expiresAt.toISOString(), user: await getMe(userId) });
}
