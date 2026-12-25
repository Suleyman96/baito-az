import { openImage } from "@/server/services/files";

/**
 * Serves an uploaded image. Ids are random and an image is never changed in place
 * (replacing creates a new id), so a browser may keep it for a week without asking again. Only the browser
 * ("private"): a copy in a shared cache would still be served after the image or the account is deleted.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/images/[id]">) {
  const { id } = await params;
  const image = await openImage(id);
  if (!image) return new Response("Not found", { status: 404 });

  return new Response(image.body, {
    headers: {
      "Content-Type": image.mimeType,
      "Cache-Control": "private, max-age=604800, immutable",
      // Never let a browser guess another type from the bytes
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
