import type { NextConfig } from "next";

// Search engines are asked to stay away unless this is the real site, so a test site is never found by accident.
// Read while building: a change needs a new deployment
const indexable = process.env.SITE_INDEXABLE === "1";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  experimental: {
    serverActions: {
      // Room for up to 5 job images of at most 3 MB each (browsers shrink them first, so real uploads are far smaller)
      bodySizeLimit: "16mb",
    },
  },
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Other sites cannot show our pages in a frame (clickjacking). Same-origin frames stay allowed:
          // the application page previews the PDF CV in an iframe
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // The map page can ask where the visitor is, after they press its button. Frames of other sites never can
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          ...(indexable ? [] : [{ key: "X-Robots-Tag", value: "noindex" }]),
        ],
      },
      {
        // Private CVs send no referrer at all; config headers win over the route's own, so it is repeated here
        source: "/api/resumes/:id",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
