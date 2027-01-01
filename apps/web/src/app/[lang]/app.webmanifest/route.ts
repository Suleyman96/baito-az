import type { MetadataRoute } from "next";
import { site } from "@/config/site";
import { hasLocale, locales } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { BACKGROUND } from "@/lib/page-colors";

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

/**
 * What a phone needs to put the site on its home screen: name, icon, and that it opens in its own window. One per
 * language, so that it opens in the language in which it was added; app/manifest.ts could only give one for all.
 */
export async function GET(_request: Request, { params }: RouteContext<"/[lang]/app.webmanifest">) {
  const { lang } = await params;
  if (!hasLocale(lang)) return new Response(null, { status: 404 });
  const manifest: MetadataRoute.Manifest = {
    // The same app in every language: adding it again replaces it
    id: "/",
    name: site.name,
    short_name: site.name,
    description: getDictionary(lang).meta.description,
    lang,
    start_url: `/${lang}`,
    scope: "/",
    display: "standalone",
    background_color: BACKGROUND.light,
    theme_color: BACKGROUND.light,
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json" } });
}
