import { buildPath, HEADERS, RESUME_MIME_TYPES, type Resume } from "@baito/contracts";
import { Directory, File, Paths } from "expo-file-system";

import { appPlatform, appVersion, apiUrl } from "@/api/config";
import { ApiError } from "@/api/errors";
import { endSession, getToken } from "@/auth/session";

/** 5 MB on a slow connection */
const longestDownloadMs = 120_000;

export type ReceivedResume = Pick<Resume, "id" | "fileName" | "mimeType">;

const [pdf, doc, docx] = RESUME_MIME_TYPES;
const endings: Record<string, string | undefined> = { [pdf]: "pdf", [doc]: "doc", [docx]: "docx" };

const folder = () => new Directory(Paths.cache, "received-resumes");

/** CVs are personal: the copies made for looking at them do not stay in the app */
export function forgetResumes() {
  try {
    folder().delete();
  } catch {
    // There are none
  }
}

/** The phone's downloader tells the HTTP status only inside its message */
function toApiError(error: unknown, timedOut: boolean): ApiError {
  const status = /status:? (\d{3})/.exec(String(error))?.[1];
  if (status === "401") return new ApiError("UNAUTHENTICATED");
  if (status === "404") return new ApiError("NOT_FOUND");
  if (status) return new ApiError("INTERNAL");
  return new ApiError(timedOut ? "TIMEOUT" : "NETWORK");
}

/** The address of a CV needs the login, so no other app could open it: the file is brought to the phone first */
async function download({ id, mimeType }: ReceivedResume): Promise<File> {
  forgetResumes();
  folder().create({ intermediates: true, idempotent: true });
  const token = await getToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), longestDownloadMs);
  try {
    // Not under the applicant's file name, which may have signs that a path cannot have
    return await File.downloadFileAsync(
      apiUrl + buildPath("getResumeFile", { id }),
      new File(folder(), `cv.${endings[mimeType] ?? "pdf"}`),
      {
        headers: {
          [HEADERS.appVersion]: appVersion,
          [HEADERS.appPlatform]: appPlatform,
          ...(token ? { [HEADERS.authorization]: `Bearer ${token}` } : {}),
        },
        idempotent: true,
        signal: controller.signal,
      },
    );
  } catch (error) {
    const problem = toApiError(error, controller.signal.aborted);
    if (problem.code === "UNAUTHENTICATED" && token) await endSession(token);
    throw problem;
  } finally {
    clearTimeout(timer);
  }
}

/** Shows a CV: on an iPhone over the app, on Android in an app that can read such files. false: there is none */
export async function openResume(resume: ReceivedResume): Promise<boolean> {
  const file = await download(resume);
  const { mimeType, fileName } = resume;
  if (!(await file.canPreview({ mimeType }))) return false;
  await file.preview({ mimeType, title: fileName });
  return true;
}

/** Puts a CV into a folder that the user picks. false: they picked none */
export async function saveResume(resume: ReceivedResume): Promise<boolean> {
  const target = await Directory.pickDirectoryAsync().catch(() => null);
  if (!target) return false;
  const file = await download(resume);
  target.createFile(resume.fileName, resume.mimeType).write(await file.bytes());
  forgetResumes();
  return true;
}
