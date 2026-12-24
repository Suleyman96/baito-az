// The browser's side of a request: its cookies, and where the server sent it

const values = new Map<string, string>();

export const cookieJar = {
  get: (name: string) => (values.has(name) ? { name, value: values.get(name)! } : undefined),
  set: (name: string, value: string) => void values.set(name, value),
  delete: (name: string) => void values.delete(name),
};

/** Work the app left for after the response (next/server `after`) */
export const afterResponse: Promise<void>[] = [];

/** Logs in as this user with a real session row, or as nobody. */
export async function actAs(user: { id: string } | null) {
  values.clear();
  if (!user) return;
  const { setSessionCookie } = await import("@/lib/auth/session");
  const { createSession } = await import("@/server/services/sessions");
  await setSessionCookie(await createSession(user.id, { kind: "WEB" }));
}

/** Keeps this browser's cookies while other people act, and puts them back. */
export function keepBrowser() {
  const kept = [...values];
  return () => {
    values.clear();
    for (const [name, value] of kept) values.set(name, value);
  };
}

/** Runs an action that must end in a redirect, and returns its address. */
export async function redirectOf(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (e) {
    const digest = (e as { digest?: string }).digest;
    if (digest?.startsWith("NEXT_REDIRECT;")) return digest.split(";")[2];
    throw e;
  }
  throw new Error("Expected a redirect, but the action finished without one");
}

export function form(fields: Record<string, string | File>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ lang: "en", ...fields })) data.set(name, value);
  return data;
}
