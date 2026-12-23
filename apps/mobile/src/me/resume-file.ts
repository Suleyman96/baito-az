import { MAX_RESUME_BYTES, RESUME_MIME_TYPES, type FieldErrorKey } from "@baito/contracts";
import { getDocumentAsync, type DocumentPickerAsset } from "expo-document-picker";

export type ResumeFile = {
  name: string;
  mimeType: string;
  size: number;
  /** Where the phone keeps the copy it made for the app */
  uri: string;
  /** In a browser: the file itself */
  file?: Blob;
};

const [pdf, doc, docx] = RESUME_MIME_TYPES;
const typeByEnding: Record<string, string | undefined> = { pdf, doc, docx };

/** By the end of its name, as the server does too: phones often name no type, or a general one */
const typeOf = (name: string) => typeByEnding[name.split(".").at(-1)?.toLowerCase() ?? ""];

type Choice = { file: ResumeFile } | { problem: FieldErrorKey } | null;

export function checkResume({ name, size, uri, file }: DocumentPickerAsset): Exclude<Choice, null> {
  const mimeType = typeOf(name);
  if (!mimeType) return { problem: "resumeType" };
  if (!size) return { problem: "noFile" };
  if (size > MAX_RESUME_BYTES) return { problem: "resumeTooLarge" };
  return { file: { name, mimeType, size, uri, file: file as Blob | undefined } };
}

/** Opens the phone's own file chooser. null: the user closed it */
export async function chooseResume(): Promise<Choice> {
  const { assets } = await getDocumentAsync({ type: [...RESUME_MIME_TYPES], copyToCacheDirectory: true, base64: false });
  const asset = assets?.[0];
  return asset ? checkResume(asset) : null;
}
