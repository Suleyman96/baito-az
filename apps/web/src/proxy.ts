import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, hasLocale, locales, type Locale } from "@/i18n/config";

// Picks the best supported locale from the Accept-Language header
function preferredLocale(request: NextRequest): Locale {
  const header = request.headers.get("accept-language") ?? "";
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { lang: tag.toLowerCase().split("-")[0], q: q ? Number(q) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  return ranked.find((r) => hasLocale(r.lang))?.lang as Locale | undefined ?? defaultLocale;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // PostgreSQL text cannot hold a zero character, so nothing has such an address and no search finds anything
  if (`${pathname}${request.nextUrl.search}`.includes("%00")) {
    const lang = locales.find((l) => pathname.startsWith(`/${l}/`) || pathname === `/${l}`) ?? preferredLocale(request);
    // No route has this address, so it shows the 404 page
    return NextResponse.rewrite(new URL(`/${lang}/404`, request.url));
  }
  const hasPrefix = locales.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
  if (hasPrefix) return;

  request.nextUrl.pathname = `/${preferredLocale(request)}${pathname}`;
  return NextResponse.redirect(request.nextUrl);
}

export const config = {
  // Skip Next.js internals and static files. Under a language a dot can also be part of an id
  matcher: ["/((?!_next|api|.*\\..*).*)", "/(az|en|ja|ru)/(.*)"],
};
