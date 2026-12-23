import type { UploadPurpose, UploadTicket } from "@baito/contracts";

/** Errors of any file, next to those of images (lib/images.ts) and CVs (lib/resumes.ts). Texts: dict.upload */
export type UploadErrorKey = "uploadFailed" | "uploadInvalid" | "tooManyRequests";

/** Files that did not reach storage directly are sent with the form instead, up to this size in all: Vercel refuses requests over 4.5 MB */
export const MAX_FORM_FILES_BYTES = 4 * 1024 * 1024;

/** What the browser says about a file before it sends it */
export type UploadRequest = { purpose: UploadPurpose; fileName: string; mimeType: string; size: number };
export type UploadAnswer<Data, Key extends string> = ({ ok: true } & Data) | { ok: false; error: Key | UploadErrorKey };
export type { UploadPurpose, UploadTicket };
