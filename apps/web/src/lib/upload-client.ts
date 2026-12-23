// Sends a chosen file straight to storage, so its size is not limited by what our server accepts in one request

import { ALLOWED_IMAGE_TYPES } from "./images";
import { RESUME_TYPES, type ResumeExtension } from "./resumes";
import { finishUpload, startUpload } from "./upload-actions";
import type { UploadPurpose, UploadTicket } from "./uploads";

/** Browsers name a file's type from its extension, and some computers do not know Word files */
function typeOf(file: File, purpose: UploadPurpose): string {
  if (purpose !== "RESUME") return file.type || ALLOWED_IMAGE_TYPES[0];
  return RESUME_TYPES[file.name.split(".").pop()?.toLowerCase() as ResumeExtension] ?? file.type;
}

/** XMLHttpRequest because fetch cannot tell how much was sent */
function send(file: File, { url, method, headers }: UploadTicket, onProgress: (percent: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.floor((e.loaded / e.total) * 100));
    request.onload = () => resolve(request.status >= 200 && request.status < 300);
    request.onerror = request.onabort = request.ontimeout = () => resolve(false);
    request.open(method, url);
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.send(file);
  });
}

/** Gives the id to put into the form, or the reason it did not work. Never throws. */
export async function uploadFile(purpose: UploadPurpose, file: File, onProgress: (percent: number) => void) {
  try {
    const started = await startUpload({ purpose, fileName: file.name, mimeType: typeOf(file, purpose), size: file.size });
    if (!started.ok) return started;
    if (!(await send(file, started.ticket, onProgress))) return { ok: false, error: "uploadFailed" } as const;
    return await finishUpload(started.ticket.id);
  } catch {
    // The connection to our own server failed
    return { ok: false, error: "uploadFailed" } as const;
  }
}
