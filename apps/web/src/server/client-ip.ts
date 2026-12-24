import { isIP } from "node:net";

let warned = false;

/**
 * The address of the person making the request, for the limits per IP; null when nothing trustworthy names it.
 *
 * On Vercel (VERCEL is set) it is `x-vercel-forwarded-for`: Vercel's edge writes it and replaces whatever the
 * client sent. Assumptions: "Automatically expose System Environment Variables" is on in the project, and no
 * other proxy stands in front of Vercel (its address would be seen instead of the visitor's).
 *
 * Anywhere else every such header can be sent by the client, so none is read unless CLIENT_IP_HEADER names the
 * one that the server's own proxy always sets. In a list, the last address is the one that proxy added.
 */
export function clientIp(headers: Headers): string | null {
  const name = process.env.VERCEL ? "x-vercel-forwarded-for" : process.env.CLIENT_IP_HEADER?.trim();
  if (!name) {
    if (process.env.NODE_ENV === "production" && !warned) {
      warned = true;
      console.warn("Limits per IP address are off: not on Vercel, and CLIENT_IP_HEADER is not set");
    }
    return null;
  }
  return limitedAddress(headers.get(name)?.split(",").at(-1)?.trim() ?? "");
}

/** What one visitor counts as: an IPv4 address, or the /64 network an IPv6 user can pick addresses from freely */
function limitedAddress(address: string): string | null {
  const version = isIP(address);
  if (version !== 6) return version === 4 ? address : null;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return mapped[1];
  const [start, end] = address.toLowerCase().split("%")[0].split("::").map((part) => (part ? part.split(":") : []));
  const groups = end ? [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end] : start;
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(":")}::/64`;
}
