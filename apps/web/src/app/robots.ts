import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { appUrl } from "@/lib/notification-email";

// A test site is kept out of search engines by a header (next.config.ts), which they only see on pages they may read
export default async function robots(): Promise<MetadataRoute.Robots> {
  // The address is a setting of the running site, not of the build
  await connection();
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${appUrl()}/sitemap.xml` };
}
