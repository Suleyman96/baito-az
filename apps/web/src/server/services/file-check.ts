import "server-only";
import type { UploadPurpose } from "@baito/contracts";
import sharp from "sharp";
import { MAX_IMAGE_BYTES, sniffImageType, type ImageErrorKey, type ImageType } from "@/lib/images";
import { checkResume, cleanFileName, MAX_RESUME_BYTES, RESUME_TYPES, type ResumeErrorKey } from "@/lib/resumes";
import { fail, failForm, ok, type Failure, type Result } from "./result";

// What a file really is, from its bytes. Its name and the type the client gave can be anything.

export type FileErrorKey = ImageErrorKey | ResumeErrorKey;
export type CheckedFile = { data: Uint8Array; mimeType: string; /** CVs only */ fileName: string | null };

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  ...Object.fromEntries(Object.entries(RESUME_TYPES).map(([extension, type]) => [type, extension])),
};
export const extensionOf = (mimeType: string) => EXTENSIONS[mimeType];

/** Large enough for any screen; the website already sends less */
const MAX_IMAGE_SIDE = 2000;
/** A small file can hold a huge picture that fills the memory when it is opened. Phone cameras stay below this */
const MAX_IMAGE_PIXELS = 100_000_000;

export const maxBytesOf = (purpose: UploadPurpose) => (purpose === "RESUME" ? MAX_RESUME_BYTES : MAX_IMAGE_BYTES);
export const tooLarge = (purpose: UploadPurpose): Failure<FileErrorKey> => fail("TOO_LARGE", { size: purpose === "RESUME" ? "resumeTooLarge" : "imageTooLarge" });

/** Does this name fit the type? Told before the upload, so nobody sends 5 MB for nothing */
export const nameFits = (fileName: string, mimeType: string) => cleanFileName(fileName).toLowerCase().endsWith(`.${extensionOf(mimeType)}`);

/**
 * The picture drawn anew: turned the right way up, at most 2000 px, without anything the camera wrote into the file
 * (place, time, device) or that someone hid in it. null when it is not a picture that can be opened.
 */
async function redraw(data: Uint8Array, type: ImageType): Promise<CheckedFile | null> {
  try {
    const image = sharp(data, { limitInputPixels: MAX_IMAGE_PIXELS }).autoOrient().resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: "inside", withoutEnlargement: true });
    const same = type === "image/jpeg" ? image.jpeg({ quality: 85 }) : type === "image/png" ? image.png() : image.webp({ quality: 85 });
    const drawn = await same.toBuffer();
    if (drawn.byteLength <= MAX_IMAGE_BYTES) return { data: drawn, mimeType: type, fileName: null };
    // A photo saved as PNG can come out larger than it was
    return { data: await sharp(drawn).webp({ quality: 80 }).toBuffer(), mimeType: "image/webp", fileName: null };
  } catch {
    return null;
  }
}

/** The file to keep, or why it is refused. */
export async function checkFile(purpose: UploadPurpose, data: Uint8Array, fileName: string | null): Promise<Result<CheckedFile, FileErrorKey>> {
  if (data.byteLength > maxBytesOf(purpose)) return tooLarge(purpose);
  if (purpose === "RESUME") {
    const resume = checkResume(data, fileName ?? "");
    return "error" in resume ? failForm("VALIDATION", resume.error) : ok({ data, mimeType: resume.type, fileName: resume.fileName });
  }
  const type = sniffImageType(data);
  const image = type && (await redraw(data, type));
  return image ? ok(image) : failForm("VALIDATION", "imageType");
}
