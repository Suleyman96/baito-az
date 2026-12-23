import { contentDisposition } from "@/lib/resumes";
import type { OpenFile } from "@/server/services/files";

/**
 * A CV as an answer, for the website and the app. PDFs open in the browser's viewer; Word files, and any file with
 * `download`, are downloaded. The type is one of our three, found in the file itself, and "nosniff" keeps the
 * browser from guessing another: a CV is never run as a page or a script of this site.
 */
export function resumeResponse({ body, mimeType, fileName }: OpenFile & { fileName: string }, download: boolean): Response {
  const inline = !download && mimeType === "application/pdf";
  return new Response(body, {
    headers: {
      "Content-Type": mimeType,
      "Content-Disposition": contentDisposition(fileName, inline),
      // Private: never stored by shared caches or kept by the browser after logout
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
