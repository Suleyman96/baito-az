import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Cursors of lists whose order or content depends on where the user is. Cursors are part of web addresses, which end
// up in server logs, and the last job of such a page tells roughly where the user was. So these are encrypted.

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;

// Without a secret each server process has its own key: a list then has to be loaded again after a restart
const processSecret = randomBytes(32).toString("hex");
let warned = false;

function key() {
  const secret = process.env.CURSOR_SECRET;
  if (!secret && process.env.NODE_ENV === "production" && !warned) {
    warned = true;
    console.warn("CURSOR_SECRET is not set: with several server instances, the next page of a list by distance can be refused.");
  }
  return createHash("sha256").update(secret || processSecret).digest();
}

export function sealCursor(content: unknown): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key(), iv);
  const text = Buffer.concat([cipher.update(JSON.stringify(content), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), text]).toString("base64url");
}

/** What sealCursor was given; undefined for anything it did not make. */
export function openCursor(cursor: string): unknown {
  const bytes = Buffer.from(cursor, "base64url");
  if (bytes.length <= IV_BYTES + TAG_BYTES) return undefined;
  try {
    const decipher = createDecipheriv(ALGORITHM, key(), bytes.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8"));
  } catch {
    return undefined;
  }
}
