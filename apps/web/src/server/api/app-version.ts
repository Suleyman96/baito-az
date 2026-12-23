import { HEADERS } from "@baito/contracts";
import { MIN_APP_VERSION } from "@/config/app-version";

const parse = (version: string) => /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/.exec(version.trim())?.slice(1).map(Number);

/**
 * Is this request from an app version that is no longer supported? Requests without readable version headers
 * are let through: this check is for our own old apps, not a protection against anyone.
 */
export function isOutdated(headers: Headers, oldest: Record<string, string> = MIN_APP_VERSION): boolean {
  const platform = headers.get(HEADERS.appPlatform)?.trim().toLowerCase() ?? "";
  const version = parse(headers.get(HEADERS.appVersion) ?? "");
  const required = Object.hasOwn(oldest, platform) ? parse(oldest[platform]) : undefined;
  if (!version || !required) return false;
  const difference = version.map((part, i) => part - required[i]).find((d) => d !== 0) ?? 0;
  return difference < 0;
}
