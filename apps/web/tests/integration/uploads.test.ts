import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import * as cleanRoute from "@/app/api/cron/clean-files/route";
import * as imagesRoute from "@/app/api/images/[id]/route";
import * as avatarRoute from "@/app/api/v1/me/avatar/route";
import * as resumeRoute from "@/app/api/v1/me/resume/route";
import * as uploadsRoute from "@/app/api/v1/uploads/route";
import { PUT as localUpload } from "@/app/api/local-files/[...key]/route";
import { db } from "@/lib/db";
import { MAX_IMAGE_BYTES } from "@/lib/images";
import { MAX_RESUME_BYTES } from "@/lib/resumes";
import { startUpload } from "@/lib/upload-actions";
import { deleteQueuedFiles } from "@/server/services/files";
import { createUpload } from "@/server/services/uploads";
import { LIMITS, limitKey } from "@/server/services/rate-limit";
import { callApi, tokenOf } from "./api";
import { createAdmin, createEmployer, createSeeker, pdf } from "./data";
import { actAs, afterResponse } from "./request";
import { askUpload, complete, isStored, keyOf, PHOTO, phonePhoto, send, sent, stored, uploaded } from "./upload";

vi.setConfig({ testTimeout: 30_000 });

const setResume = async (user: { id: string }, uploadId: string | null) => callApi("setResume", resumeRoute, { token: await tokenOf(user), body: { uploadId } });
const setAvatar = async (user: { id: string }, uploadId: string | null) => callApi("setAvatar", avatarRoute, { token: await tokenOf(user), body: { uploadId } });
const uploadInvalid = { status: 422, fields: { form: "uploadInvalid" } };
const endNow = (id: string) => db.upload.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
const done = () => Promise.all(afterResponse);

describe("sending a CV", () => {
  it("goes to storage, is checked and becomes the seeker's CV", async () => {
    const seeker = await createSeeker();
    const file = pdf("From a phone");
    const ticket = await sent(seeker, file, { fileName: "Mənim CV.pdf" });
    expect(ticket).toMatchObject({ method: "PUT", headers: { "Content-Type": "application/pdf" } });
    expect(new Date(ticket.expiresAt).getTime() - Date.now()).toBeGreaterThan(10 * 60_000);
    const incoming = await keyOf("upload", ticket.id);

    const ready = { id: ticket.id, purpose: "RESUME", status: "READY", fileName: "Mənim CV.pdf", mimeType: "application/pdf", size: file.byteLength };
    expect((await complete(seeker, ticket.id)).json).toEqual(ready);
    // The app may repeat it when the answer got lost
    expect((await complete(seeker, ticket.id)).json).toEqual(ready);
    expect(await isStored(incoming)).toBe(false);

    const { status, json } = await setResume(seeker, ticket.id);
    expect([status, json]).toMatchObject([200, { resume: { fileName: "Mənim CV.pdf", size: file.byteLength } }]);
    expect(await stored(await keyOf("resume", json.resume.id))).toEqual(file);
    expect(await db.resume.findUnique({ where: { id: json.resume.id } })).toMatchObject({ data: null, ownerId: seeker.id });
    expect(await db.upload.findUnique({ where: { id: ticket.id } })).toBeNull();
  });

  it("cannot change a checked file through the old address", async () => {
    const seeker = await createSeeker();
    const ticket = await sent(seeker, pdf("Checked"));
    await complete(seeker, ticket.id);
    // The address is free again, but what arrives there is not the file that was checked
    await send(ticket, pdf("Swapped"));
    const { json } = await setResume(seeker, ticket.id);
    expect(await stored(await keyOf("resume", json.resume.id))).toEqual(pdf("Checked"));
    const incoming = new URL(ticket.url).pathname.replace("/api/local-files/", "");
    // Whatever arrived there late is deleted when the address has ended
    expect(await db.fileDeletion.findUnique({ where: { storageKey: incoming } })).not.toBeNull();
  });

  it("is refused when it is not what its name says, and deleted", async () => {
    const seeker = await createSeeker();
    const ticket = await sent(seeker, new TextEncoder().encode("<script>alert(1)</script>"));
    const incoming = await keyOf("upload", ticket.id);
    expect(await complete(seeker, ticket.id)).toMatchObject({ status: 422, fields: { form: "resumeType" } });
    expect(await isStored(incoming)).toBe(false);
    expect((await complete(seeker, ticket.id)).status).toBe(404);
  });

  it("is refused when it is too large, however small the client said it is", async () => {
    const seeker = await createSeeker();
    const ticket = (await askUpload(seeker, { size: 10 })).json;
    const large = new Uint8Array(MAX_RESUME_BYTES + 1);
    large.set(pdf("x"));
    expect((await send(ticket, large)).status).toBe(413);
    expect(await complete(seeker, ticket.id)).toMatchObject(uploadInvalid);
    expect(await askUpload(seeker, { size: MAX_RESUME_BYTES + 1 })).toMatchObject({ status: 413, fields: { size: "resumeTooLarge" } });
  });

  it("is refused before it is sent when its name and type do not fit", async () => {
    const seeker = await createSeeker();
    expect(await askUpload(seeker, { fileName: "cv.exe" })).toMatchObject({ status: 422, fields: { fileName: "resumeType" } });
    expect(await askUpload(seeker, { mimeType: "text/html" })).toMatchObject({ status: 422 });
    expect(await askUpload(seeker, { purpose: "AVATAR" })).toMatchObject({ status: 422 });
  });
});

describe("an upload belongs to one person, one purpose and one use", () => {
  it("is not found by anyone else", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const ticket = await sent(seeker, pdf("Mine"));
    expect((await complete(other, ticket.id)).status).toBe(404);
    await complete(seeker, ticket.id);
    expect(await setResume(other, ticket.id)).toMatchObject(uploadInvalid);
    expect((await setResume(seeker, ticket.id)).status).toBe(200);
  });

  it("cannot be used for something else, before it is complete, twice or late", async () => {
    const seeker = await createSeeker();
    const photo = await uploaded(seeker, await phonePhoto(), { purpose: "AVATAR", ...PHOTO });
    expect(await setResume(seeker, photo)).toMatchObject(uploadInvalid);
    const pending = await sent(seeker, pdf("Pending"));
    expect(await setResume(seeker, pending.id)).toMatchObject(uploadInvalid);

    const twice = await uploaded(seeker);
    const answers = await Promise.all([setResume(seeker, twice), setResume(seeker, twice)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 422]);

    const late = await uploaded(seeker);
    await endNow(late);
    expect(await setResume(seeker, late)).toMatchObject(uploadInvalid);
    await endNow(pending.id);
    expect(await complete(seeker, pending.id)).toMatchObject(uploadInvalid);
    expect((await setResume(seeker, "missing")).status).toBe(422);
  });

  it("can be completed only after the file has arrived", async () => {
    const seeker = await createSeeker();
    const { json: ticket } = await askUpload(seeker);
    expect(await complete(seeker, ticket.id)).toMatchObject(uploadInvalid);
    await send(ticket, pdf("Now"));
    expect((await complete(seeker, ticket.id)).status).toBe(200);
  });

  it("gives one checked file for two requests at once", async () => {
    const seeker = await createSeeker();
    const { id } = await sent(seeker, pdf("Twice"));
    const answers = await Promise.all([complete(seeker, id), complete(seeker, id)]);
    expect(answers.map(({ status }) => status)).toContain(200);
    expect(await isStored(await keyOf("upload", id))).toBe(true);
    expect((await setResume(seeker, id)).status).toBe(200);
  });

  it("is opened only a few times, however often it is asked for", async () => {
    const seeker = await createSeeker();
    const { id } = await sent(seeker, pdf("Many times"));
    const answers = await Promise.all(Array.from({ length: LIMITS.completeUpload.max + 3 }, () => complete(seeker, id)));
    expect(answers.map(({ status }) => status)).toContain(200);
    expect((await db.rateLimit.findUniqueOrThrow({ where: { key: limitKey("completeUpload", id) } })).count).toBeGreaterThan(0);

    const next = await sent(seeker, pdf("Used up"));
    await db.rateLimit.create({ data: { key: limitKey("completeUpload", next.id), count: LIMITS.completeUpload.max, resetAt: new Date(Date.now() + 60_000) } });
    expect(await complete(seeker, next.id)).toMatchObject({ status: 429, fields: { form: "tooManyRequests" } });
    // A finished upload is only looked up, so that is never refused
    expect((await complete(seeker, id)).status).toBe(200);
  });

  it("is given by role, and only to people who are logged in", async () => {
    const [seeker, employer, admin] = await Promise.all([createSeeker(), createEmployer(), createAdmin()]);
    const forbidden = async (user: { id: string }, purpose: "JOB_IMAGE" | "PORTFOLIO" | "RESUME") => (await askUpload(user, purpose === "RESUME" ? {} : { purpose, ...PHOTO })).fields;
    expect(await forbidden(seeker, "JOB_IMAGE")).toEqual({ form: "employersOnly" });
    expect(await forbidden(employer, "PORTFOLIO")).toEqual({ form: "seekersOnly" });
    expect(await forbidden(employer, "RESUME")).toEqual({ form: "seekersOnly" });
    // Admins have the website only, and no CV there either
    expect((await askUpload(admin, {})).status).toBe(401);
    await actAs(admin);
    expect(await startUpload({ purpose: "RESUME", fileName: "cv.pdf", mimeType: "application/pdf", size: 1000 })).toMatchObject({ ok: false });
    expect(await createUpload(admin, { purpose: "RESUME", fileName: "cv.pdf", mimeType: "application/pdf", size: 1000 })).toMatchObject({ code: "FORBIDDEN", fields: { form: "seekersOnly" } });
    expect((await setResume(employer, null)).status).toBe(403);
    expect((await callApi("createUpload", uploadsRoute, { body: {} })).status).toBe(401);
  });

  it("is limited per person", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const asked = await Promise.all(Array.from({ length: LIMITS.uploadHour.max + 1 }, () => askUpload(seeker)));
    expect(asked.filter(({ status }) => status === 429)).toHaveLength(1);
    expect((await askUpload(other)).status).toBe(201);
  });
});

describe("sending a picture", () => {
  it("turns it the right way up and removes where it was taken", async () => {
    const seeker = await createSeeker();
    const photo = await phonePhoto();
    expect((await sharp(photo).metadata()).exif?.includes("PhoneMaker")).toBe(true);
    const { json } = await setAvatar(seeker, await uploaded(seeker, photo, { purpose: "AVATAR", ...PHOTO }));
    const file = await stored(await keyOf("image", json.avatar.id));
    const seen = await sharp(file!).metadata();
    expect(seen).toMatchObject({ format: "jpeg", width: 300, height: 400 });
    expect([seen.exif, seen.xmp, seen.iptc, seen.orientation]).toEqual([undefined, undefined, undefined, undefined]);

    const shown = await imagesRoute.GET(new Request("http://test"), { params: Promise.resolve({ id: json.avatar.id }) });
    expect([shown.status, shown.headers.get("Content-Type"), shown.headers.get("Cache-Control")]).toEqual([200, "image/jpeg", "public, max-age=31536000, immutable"]);
    expect(new Uint8Array(await shown.arrayBuffer())).toEqual(file);
  });

  it("takes PNG and WebP, makes huge ones smaller, and keeps the type honest", async () => {
    const employer = await createEmployer();
    const large = sharp({ create: { width: 5000, height: 1000, channels: 3, background: "#369" } });
    const webp = new Uint8Array(await large.clone().webp().toBuffer());
    const id = await uploaded(employer, webp, { purpose: "JOB_IMAGE", fileName: "a.webp", mimeType: "image/webp" });
    expect(await sharp((await stored(await keyOf("upload", id)))!).metadata()).toMatchObject({ format: "webp", width: 2000, height: 400 });
    // Called a JPEG, but it is a PNG: kept as what it is
    const png = new Uint8Array(await large.clone().resize(50).png().toBuffer());
    const ticket = await sent(employer, png, { purpose: "JOB_IMAGE", ...PHOTO });
    expect((await complete(employer, ticket.id)).json).toMatchObject({ mimeType: "image/png", fileName: null });
  });

  it("refuses files that only start like a picture, or are none", async () => {
    const seeker = await createSeeker();
    const broken = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new TextEncoder().encode("<script>")]);
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
    for (const data of [broken, svg, pdf("not a photo"), new Uint8Array()]) {
      const { json: ticket } = await askUpload(seeker, { purpose: "AVATAR", ...PHOTO });
      await send(ticket, data);
      expect(await complete(seeker, ticket.id)).toMatchObject({ status: 422, fields: { form: "imageType" } });
    }
    expect(await askUpload(seeker, { purpose: "AVATAR", ...PHOTO, size: MAX_IMAGE_BYTES + 1 })).toMatchObject({ status: 413, fields: { size: "imageTooLarge" } });
  });

  it("deletes the photo it replaces, and a removed one", async () => {
    const seeker = await createSeeker();
    const photo = async () => uploaded(seeker, await phonePhoto(), { purpose: "AVATAR", ...PHOTO });
    const first = (await setAvatar(seeker, await photo())).json.avatar.id;
    const firstKey = await keyOf("image", first);
    const second = (await setAvatar(seeker, await photo())).json.avatar.id;
    const secondKey = await keyOf("image", second);
    await done();
    // The route starts deleting before its own change is saved in this test; the next run takes the rest
    await deleteQueuedFiles();
    expect([await isStored(firstKey), await isStored(secondKey), await keyOf("image", first)]).toEqual([false, true, null]);
    expect((await setAvatar(seeker, null)).json).toEqual({ avatar: null });
    await deleteQueuedFiles();
    expect([await isStored(secondKey), await keyOf("image", second)]).toEqual([false, null]);
  });
});

describe("the daily clean-up", () => {
  const run = (secret = "sixteen-characters") => cleanRoute.GET(new Request("http://test", { headers: { Authorization: `Bearer ${secret}` } }));

  it("deletes uploads nobody used, and nothing else", async () => {
    vi.stubEnv("CRON_SECRET", "sixteen-characters");
    const seeker = await createSeeker();
    const [ready, pending, fresh] = [await uploaded(seeker), (await sent(seeker, pdf("Never completed"))).id, await uploaded(seeker)];
    const { json } = await setResume(seeker, await uploaded(seeker));
    const [readyKey, pendingKey, freshKey, usedKey] = await Promise.all([keyOf("upload", ready), keyOf("upload", pending), keyOf("upload", fresh), keyOf("resume", json.resume.id)]);
    await endNow(ready);
    await endNow(pending);

    expect((await run("wrong-secret-16-c")).status).toBe(401);
    expect(await isStored(readyKey)).toBe(true);
    expect((await run()).status).toBe(200);
    expect(await Promise.all([readyKey, pendingKey, freshKey, usedKey].map(isStored))).toEqual([false, false, true, true]);
    expect(await db.upload.findMany({ where: { userId: seeker.id }, select: { id: true } })).toEqual([{ id: fresh }]);
    vi.unstubAllEnvs();
  });
});

describe("the local upload address", () => {
  it("does not exist on a real site", async () => {
    const { json: ticket } = await askUpload(await createSeeker());
    vi.stubEnv("VERCEL", "1");
    const key = new URL(ticket.url).pathname.replace("/api/local-files/", "").split("/");
    expect((await localUpload(new Request(ticket.url, { method: "PUT", body: "x" }), { params: Promise.resolve({ key }) })).status).toBe(404);
    vi.unstubAllEnvs();
  });
});
