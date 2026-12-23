"use server";

import { uploadBodySchema, toFieldErrors } from "@baito/contracts";
import { getViewer } from "@/lib/auth/session";
import { describeError } from "@/server/log";
import type { FileErrorKey } from "@/server/services/file-check";
import * as uploads from "@/server/services/uploads";
import type { UploadAnswer, UploadErrorKey, UploadRequest, UploadTicket } from "./uploads";

// The website's side of /api/v1/uploads, used by uploadFile() in lib/upload-client.ts

const SHOWN: readonly string[] = ["imageType", "imageTooLarge", "resumeType", "resumeTooLarge", "uploadInvalid", "tooManyRequests"] satisfies (FileErrorKey | UploadErrorKey)[];

/** The first error the forms have a text for */
const errorOf = (fields: Partial<Record<string, string>> = {}) =>
  (Object.values(fields).find((key) => key && SHOWN.includes(key)) ?? "uploadFailed") as FileErrorKey | UploadErrorKey;

function failed(error: unknown) {
  console.error("Upload failed:", describeError(error));
  return { ok: false, error: "uploadFailed" } as const;
}

/** An address to send one file to. */
export async function startUpload(request: UploadRequest): Promise<UploadAnswer<{ ticket: UploadTicket }, FileErrorKey>> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "uploadFailed" };
  const parsed = uploadBodySchema.safeParse(request);
  if (!parsed.success) return { ok: false, error: errorOf(toFieldErrors(parsed.error)) };
  try {
    const result = await uploads.createUpload(viewer, parsed.data);
    return result.ok ? { ok: true, ticket: result.data } : { ok: false, error: errorOf(result.fields) };
  } catch (error) {
    return failed(error);
  }
}

/** The file was sent: the server checks it. */
export async function finishUpload(id: string): Promise<UploadAnswer<{ id: string }, FileErrorKey>> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "uploadFailed" };
  try {
    const result = await uploads.completeUpload(viewer, String(id));
    return result.ok ? { ok: true, id: result.data.id } : { ok: false, error: errorOf(result.fields) };
  } catch (error) {
    return failed(error);
  }
}
