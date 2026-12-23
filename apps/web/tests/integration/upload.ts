import { randomUUID } from "node:crypto";
import type { UploadPurpose, UploadTicket } from "@baito/contracts";
import sharp from "sharp";
import * as completeRoute from "@/app/api/v1/uploads/[id]/complete/route";
import * as uploadsRoute from "@/app/api/v1/uploads/route";
import { PUT } from "@/app/api/local-files/[...key]/route";
import { db } from "@/lib/db";
import { getStorage } from "@/server/storage";
import { callApi, tokenOf } from "./api";
import { pdf } from "./data";

// Uploading as the app does: ask for an address, send the file there, say it is done

export type Bytes = Uint8Array<ArrayBuffer>;
type Ask = { purpose?: UploadPurpose; fileName?: string; mimeType?: string; size?: number };
const PDF = { purpose: "RESUME", fileName: "cv.pdf", mimeType: "application/pdf", size: 100 } as const;

export const askUpload = async (user: { id: string }, ask: Ask = {}) => callApi("createUpload", uploadsRoute, { token: await tokenOf(user), body: { ...PDF, ...ask } });
export const complete = async (user: { id: string }, id: string) => callApi("completeUpload", completeRoute, { token: await tokenOf(user), params: { id } });

/** Sends the file to the ticket's address with only what the ticket says */
export function send({ url, method, headers }: UploadTicket, data: Bytes) {
  const key = new URL(url).pathname.replace("/api/local-files/", "").split("/");
  return PUT(new Request(url, { method, headers, body: data }), { params: Promise.resolve({ key }) });
}

/** A ticket whose file has been sent */
export async function sent(user: { id: string }, data: Bytes, ask: Ask = {}): Promise<UploadTicket> {
  const { json } = await askUpload(user, ask);
  const response = await send(json, data);
  if (!response.ok) throw new Error(`The upload failed with ${response.status}`);
  return json;
}

/** The id of a completed upload */
export async function uploaded(user: { id: string }, data: Bytes = pdf(randomUUID()), ask: Ask = {}): Promise<string> {
  const { id } = await sent(user, data, ask);
  const answer = await complete(user, id);
  if (answer.status !== 200) throw new Error(`Completing failed: ${JSON.stringify(answer)}`);
  return id;
}

export const PHOTO = { fileName: "photo.jpg", mimeType: "image/jpeg" } as const;

/** A photo as a phone makes it: with the place where it was taken, and turned by a note in the file */
export async function phonePhoto(width = 400, height = 300): Promise<Bytes> {
  const image = sharp({ create: { width, height, channels: 3, background: "#c63" } }).jpeg();
  const place = { IFD0: { Make: "PhoneMaker" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "40/1 24/1 0/1" } };
  return new Uint8Array(await image.withExif(place).withMetadata({ orientation: 6 }).toBuffer());
}

export const keyOf = async (table: "image" | "resume" | "upload", id: string) => {
  const query = { where: { id }, select: { storageKey: true } };
  const row = table === "image" ? await db.image.findUnique(query) : table === "resume" ? await db.resume.findUnique(query) : await db.upload.findUnique(query);
  return row?.storageKey ?? null;
};

export async function stored(key: string | null): Promise<Bytes | null> {
  const file = key && (await getStorage().read(key));
  return file ? new Uint8Array(await new Response(file.body).arrayBuffer()) : null;
}
export const isStored = async (key: string | null) => (await stored(key)) !== null;
