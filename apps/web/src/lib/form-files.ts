import "server-only";
import type { UploadPurpose } from "@baito/contracts";
import { describeError } from "@/server/log";
import type { FileErrorKey } from "@/server/services/file-check";
import type { Viewer } from "@/server/services/result";
import { receiveUpload } from "@/server/services/uploads";
import type { UploadErrorKey } from "./uploads";

// Files of the website's forms. The browser sends them to storage first and puts the upload's id into the form.
// One that is not there yet (no JavaScript, or the upload failed) comes with the form itself, as small files can.

type Received = { ids: string[] } | { error: FileErrorKey | UploadErrorKey };

const isChosen = (entry: FormDataEntryValue | undefined): entry is File => entry instanceof File && entry.size > 0;

/** Files that came with the form, as completed uploads. Empty file inputs (nothing chosen) are skipped. */
async function receive(viewer: Pick<Viewer, "id" | "role">, purpose: UploadPurpose, entries: FormDataEntryValue[]): Promise<Received> {
  const ids: string[] = [];
  for (const entry of entries) {
    if (typeof entry === "string") {
      if (entry) ids.push(entry);
      continue;
    }
    if (!isChosen(entry)) continue;
    const sent = { data: new Uint8Array(await entry.arrayBuffer()), fileName: entry.name };
    const result = await receiveUpload(viewer, purpose, sent).catch((error: unknown) => {
      // Storage does not answer: the form keeps what the user typed and says so
      console.error("Storing a file failed:", describeError(error));
      return null;
    });
    if (!result) return { error: "uploadFailed" };
    if (!result.ok) return { error: Object.values(result.fields ?? {}).find((key) => key !== "seekersOnly" && key !== "employersOnly") ?? "uploadFailed" };
    ids.push(result.data);
  }
  return { ids };
}

/** The one file of a form: `uploadId`, or the file input `name`. No ids when nothing was chosen. */
export function readFile(viewer: Pick<Viewer, "id" | "role">, purpose: UploadPurpose, formData: FormData, name: string) {
  const uploadId = String(formData.get("uploadId") ?? "");
  return receive(viewer, purpose, uploadId ? [uploadId] : formData.getAll(name).slice(0, 1));
}

/**
 * New pictures in the order the user sees them. Each has an `imageUpload` field with the upload's id, or empty when
 * the picture is the next one of the `images` file input. `room` is how many more fit.
 */
export async function readImages(viewer: Pick<Viewer, "id" | "role">, purpose: UploadPurpose, formData: FormData, room: number): Promise<Received> {
  const files = formData.getAll("images").filter(isChosen);
  const inOrder = formData.getAll("imageUpload").map((id) => String(id) || files.shift());
  const entries = [...inOrder, ...files].filter((entry) => entry !== undefined);
  if (entries.length > room) return { error: "imagesTooMany" };
  return receive(viewer, purpose, entries);
}
