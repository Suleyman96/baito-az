import { afterEach, describe, expect, it, vi } from "vitest";
import { clientIp } from "../client-ip";

const SPOOFED = { "x-forwarded-for": "1.1.1.1", "x-real-ip": "2.2.2.2", "x-vercel-forwarded-for": "203.0.113.7", forwarded: "for=3.3.3.3" };

afterEach(() => vi.unstubAllEnvs());

describe("clientIp", () => {
  it("reads only the header Vercel writes when on Vercel", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("CLIENT_IP_HEADER", "x-real-ip");
    expect(clientIp(new Headers(SPOOFED))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1" }))).toBeNull();
  });

  it("trusts no header elsewhere unless one is named", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("CLIENT_IP_HEADER", "");
    expect(clientIp(new Headers(SPOOFED))).toBeNull();
    vi.stubEnv("CLIENT_IP_HEADER", "x-forwarded-for");
    // The client sent the first one, our own proxy added the last
    expect(clientIp(new Headers({ "x-forwarded-for": "9.9.9.9, 198.51.100.4" }))).toBe("198.51.100.4");
  });

  it("counts an IPv6 network as one visitor and refuses what is not an address", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("CLIENT_IP_HEADER", "x-real-ip");
    const ip = (value: string) => clientIp(new Headers({ "x-real-ip": value }));
    expect(ip("2001:DB8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(ip("2001:0db8:0001:0002:0:0:0:9")).toBe("2001:db8:1:2::/64");
    expect(ip("2001:db8::9")).toBe("2001:db8:0:0::/64");
    expect(ip("::1")).toBe("0:0:0:0::/64");
    expect(ip("::ffff:192.0.2.1")).toBe("192.0.2.1");
    expect(ip("unknown")).toBeNull();
  });
});
