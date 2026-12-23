/**
 * What may be written to the log about an unexpected error. Prisma puts the values of a failed query into its
 * messages, which can be an email, a password hash or a session's hash, so only its code and the places in our
 * code are kept.
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "Unknown error";
  const code = "code" in error && typeof error.code === "string" ? ` ${error.code}` : "";
  const hasValues = error.name.startsWith("Prisma") || error.name.startsWith("DriverAdapter");
  const places = (error.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 8);
  return [`${error.name}${code}${hasValues ? "" : `: ${error.message}`}`, ...places].join("\n");
}
