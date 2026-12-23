export type StorageKind = "blob" | "local";
type Env = Record<string, string | undefined>;

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

const parseUrl = (url: string | undefined) => (url && URL.canParse(url) ? new URL(url) : null);
const isOnThisComputer = (url: URL | null) => url !== null && LOOPBACK.includes(url.hostname) && !url.searchParams.has("host");

/**
 * Why files may not be kept in a folder of this computer, or null when they may. They would be lost with the next
 * deployment, so a real site must never do it, whatever its settings say: not on Vercel, not with a database
 * elsewhere, and a production build only for the tests (a local *_e2e or *_test database and a local address).
 */
export function localStorageProblem(env: Env): string | null {
  if (env.VERCEL) return "this is Vercel";
  const database = parseUrl(env.DATABASE_URL);
  if (!isOnThisComputer(database)) return "the database is not on this computer";
  if (env.NODE_ENV !== "production") return null;
  if (!/_(e2e|test)$/.test(decodeURIComponent(database!.pathname))) return "this is a production build and the database is not a test database";
  if (!isOnThisComputer(parseUrl(env.APP_URL))) return "this is a production build and APP_URL is not this computer";
  return null;
}

/**
 * Where files are kept. FILE_STORAGE="local" insists on this computer (the tests do, so that they never reach a
 * real store). Otherwise Vercel Blob when a store is connected, and this computer while developing.
 */
export function chooseStorage(env: Env): StorageKind {
  const local = env.FILE_STORAGE === "local";
  if (!local && (env.BLOB_STORE_ID || env.BLOB_READ_WRITE_TOKEN)) return "blob";
  const problem = localStorageProblem(env) ?? (env.NODE_ENV === "production" && !local ? "this is a production build" : null);
  if (problem) throw new Error(`No file storage: connect a private Vercel Blob store (docs/files.md). Local storage is not possible because ${problem}.`);
  return "local";
}
