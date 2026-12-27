// Used in the browser too, so it stays apart from phone-code.ts, which needs Node.js

/** The six digits of a typed or pasted code, also written like "123 456"; null when it cannot be one */
export function readCode(typed: unknown): string | null {
  const digits = typeof typed === "string" ? typed.replace(/[\s-]/g, "") : "";
  return /^\d{6}$/.test(digits) ? digits : null;
}
