import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import * as webResume from "@/app/api/resumes/[id]/route";
import * as imagesRoute from "@/app/api/images/[id]/route";
import * as resumeRoute from "@/app/api/v1/resumes/[id]/route";
import { deleteAccount, updateAvatar } from "@/lib/auth/account-actions";
import { db } from "@/lib/db";
import { createJob as createJobAction, updateJob } from "@/lib/job-actions";
import { removeResume, uploadResume } from "@/lib/resume-actions";
import { finishUpload, startUpload } from "@/lib/upload-actions";
import { getStorage } from "@/server/storage";
import { checkStoredFiles, copyFilesToStorage } from "@/server/services/copy-files";
import { deleteQueuedFiles } from "@/server/services/files";
import { tokenOf } from "./api";
import { categoryAndPlace, createAdmin, createApplication, createEmployer, createJob, createResume, createSeeker, PASSWORD, pdf } from "./data";
import { actAs, afterResponse, form, redirectOf } from "./request";
import { isStored, keyOf, PHOTO, phonePhoto, send, stored, uploaded } from "./upload";

vi.setConfig({ testTimeout: 30_000 });

const settled = async () => {
  await Promise.all(afterResponse);
  await deleteQueuedFiles();
};
const readApi = async (user: { id: string } | null, id: string, query = "") =>
  resumeRoute.GET(new Request(`http://test/api/v1/resumes/${id}${query}`, { headers: user ? { Authorization: `Bearer ${await tokenOf(user)}` } : {} }), { params: Promise.resolve({ id }) });

/** The seeker's CV, sent through the website's form */
async function storedResume(seeker: { id: string }, text = "Stored CV") {
  await actAs(seeker);
  expect(await uploadResume(undefined, form({ uploadId: await uploaded(seeker, pdf(text)) }))).toEqual({ saved: true });
  const { resumeId } = await db.user.findUniqueOrThrow({ where: { id: seeker.id } });
  return { id: resumeId!, key: await keyOf("resume", resumeId!) };
}

describe("GET /resumes/{id}", () => {
  it("gives a CV to its owner and the employer it was sent to, to an admin on the website only, and 404 to everyone else", async () => {
    const [seeker, employer, other, stranger, admin] = await Promise.all([createSeeker(), createEmployer(), createEmployer(), createSeeker(), createAdmin()]);
    const inStorage = await storedResume(seeker);
    const inDatabase = await createResume(seeker, "Stored CV");
    const job = await createJob(employer);
    for (const { id } of [inStorage, inDatabase]) {
      expect((await readApi(employer, id)).status).toBe(404);
      const application = await createApplication(job, seeker, { resumeId: id });
      await actAs(admin);
      const onWebsite = () => webResume.GET(new Request(`http://test/api/resumes/${id}`), { params: Promise.resolve({ id }) });
      for (const read of [() => readApi(seeker, id), () => readApi(employer, id), onWebsite]) {
        const response = await read();
        expect([response.status, new Uint8Array(await response.arrayBuffer())]).toEqual([200, pdf("Stored CV")]);
      }
      const refused = await Promise.all([other, stranger].map((user) => readApi(user, id)));
      expect(refused.map(({ status }) => status)).toEqual([404, 404]);
      expect([(await readApi(null, id)).status, (await readApi(admin, id)).status]).toEqual([401, 401]);
      await db.application.delete({ where: { id: application.id } });
    }
  });

  it("is never kept by caches or run by a browser, for the app and the website", async () => {
    const seeker = await createSeeker();
    const { id } = await storedResume(seeker);
    const web = (query: string) => webResume.GET(new Request(`http://test/api/resumes/${id}${query}`), { params: Promise.resolve({ id }) });
    for (const read of [(query: string) => readApi(seeker, id, query), web]) {
      const { headers } = await read("");
      expect([headers.get("Cache-Control"), headers.get("X-Content-Type-Options"), headers.get("Content-Type")]).toEqual(["private, no-store", "nosniff", "application/pdf"]);
      expect(headers.get("Content-Disposition")).toMatch(/^inline/);
      expect((await read("?download=1")).headers.get("Content-Disposition")).toMatch(/^attachment/);
    }
  });
});

describe("the website's forms", () => {
  it("send a file to storage first, and still take a small file with the form", async () => {
    const seeker = await createSeeker();
    await actAs(seeker);
    const file = pdf("From the browser");
    const started = await startUpload({ purpose: "RESUME", fileName: "cv.pdf", mimeType: "application/pdf", size: file.byteLength });
    if (!started.ok) throw new Error(started.error);
    expect((await send(started.ticket, file)).status).toBe(200);
    expect(await finishUpload(started.ticket.id)).toEqual({ ok: true, id: started.ticket.id });
    expect(await uploadResume(undefined, form({ uploadId: started.ticket.id }))).toEqual({ saved: true });
    expect(await uploadResume(undefined, form({ uploadId: started.ticket.id }))).toEqual({ error: "uploadInvalid" });
    expect(await uploadResume(undefined, form({ resume: new File([file], "form.pdf") }))).toEqual({ saved: true });
    const { resume } = await db.user.findUniqueOrThrow({ where: { id: seeker.id }, include: { resume: true } });
    expect(resume).toMatchObject({ fileName: "form.pdf", data: null });
    expect(await stored(resume!.storageKey)).toEqual(file);
  });

  it("explain what is wrong before anything is sent", async () => {
    await actAs(await createSeeker());
    expect(await startUpload({ purpose: "RESUME", fileName: "cv.txt", mimeType: "text/plain", size: 5 })).toEqual({ ok: false, error: "resumeType" });
    expect(await startUpload({ purpose: "AVATAR", fileName: "a.jpg", mimeType: "image/jpeg", size: 9e9 })).toEqual({ ok: false, error: "imageTooLarge" });
    expect(await startUpload({ purpose: "JOB_IMAGE", ...PHOTO, size: 5 })).toEqual({ ok: false, error: "uploadFailed" });
    await actAs(null);
    expect(await startUpload({ purpose: "AVATAR", ...PHOTO, size: 5 })).toEqual({ ok: false, error: "uploadFailed" });
    expect(await finishUpload("x")).toEqual({ ok: false, error: "uploadFailed" });
  });

  it("keep the form when storage does not answer", async () => {
    await actAs(await createSeeker());
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const write = vi.spyOn(getStorage(), "write").mockRejectedValueOnce(new Error("down"));
    expect(await updateAvatar(undefined, form({ avatar: new File([await phonePhoto()], "a.jpg") }))).toEqual({ error: "uploadFailed" });
    write.mockRestore();
    log.mockRestore();
  });

  it("keep the order of a job's photos, whichever way each was sent", async () => {
    const employer = await createEmployer();
    const { locationId } = await categoryAndPlace();
    const title = `Photo job ${randomUUID().replace(/[^a-z]/g, "")}`;
    const fields = form({ title, description: "A job with three photos, sent in two ways", employmentType: "PART_TIME", category: "other", locationId: String(locationId), contactPhone: "0501234567", salaryPeriod: "MONTH", payPeriod: "MONTH", salaryMin: "500", payMin: "500" });
    const [first, third] = [await uploaded(employer, await phonePhoto(100, 50), { purpose: "JOB_IMAGE", ...PHOTO }), await uploaded(employer, await phonePhoto(300, 50), { purpose: "JOB_IMAGE", ...PHOTO })];
    for (const id of [first, "", third]) fields.append("imageUpload", id);
    fields.append("images", new File([await phonePhoto(200, 50)], "second.jpg"));
    const wanted = [await keyOf("upload", first), expect.any(String), await keyOf("upload", third)];
    await actAs(employer);
    const category = await db.category.findUniqueOrThrow({ where: { slug: "other" } });
    fields.set("categoryId", String(category.id));
    const result = createJobAction(undefined, fields);
    expect(await redirectOf(result.then((state) => { throw new Error(JSON.stringify(state)); }))).toBe("/en/my/jobs?created=1");
    const job = await db.job.findFirstOrThrow({ where: { title }, include: { images: { orderBy: { position: "asc" } } } });
    expect(job.images.map(({ storageKey }) => storageKey)).toEqual(wanted);

    // A removed photo leaves storage; someone else's upload cannot be added
    const other = await createEmployer();
    fields.delete("images");
    fields.delete("imageUpload");
    fields.append("imageUpload", await uploaded(other, await phonePhoto(), { purpose: "JOB_IMAGE", ...PHOTO }));
    expect(await updateJob(job.id, undefined, fields)).toMatchObject({ errors: { images: "uploadInvalid" } });
    fields.delete("imageUpload");
    fields.set("removeImage", job.images[0].id);
    await redirectOf(updateJob(job.id, undefined, fields));
    await settled();
    expect(await Promise.all(job.images.map(({ storageKey }) => isStored(storageKey)))).toEqual([false, true, true]);
  });
});

describe("stored files are deleted", () => {
  it("with a replaced or removed CV, unless an employer has it", async () => {
    const [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
    const sentCv = await storedResume(seeker, "Sent");
    await createApplication(await createJob(employer), seeker, { resumeId: sentCv.id });
    const unsent = await storedResume(seeker, "Unsent");
    const last = await storedResume(seeker, "Last");
    await settled();
    expect(await Promise.all([sentCv, unsent, last].map(({ key }) => isStored(key)))).toEqual([true, false, true]);
    await removeResume(form({}));
    await settled();
    expect(await Promise.all([sentCv, last].map(({ key }) => isStored(key)))).toEqual([true, false]);
    expect((await readApi(employer, sentCv.id)).status).toBe(200);
  });

  it("with a deleted job", async () => {
    const employer = await createEmployer();
    const data = await phonePhoto();
    const image = await db.upload.findUniqueOrThrow({ where: { id: await uploaded(employer, data, { purpose: "JOB_IMAGE", ...PHOTO }) } });
    const { storageKey, mimeType, size } = image;
    await db.upload.delete({ where: { id: image.id } });
    const job = await createJob(employer, { images: undefined });
    await db.image.create({ data: { jobId: job.id, storageKey, mimeType, size } });
    await db.job.delete({ where: { id: job.id } });
    await settled();
    expect(await isStored(storageKey)).toBe(false);
  });

  it("with an account: photo, CVs and unused uploads", async () => {
    const seeker = await createSeeker();
    const cv = await storedResume(seeker);
    expect(await updateAvatar(undefined, form({ uploadId: await uploaded(seeker, await phonePhoto(), { purpose: "AVATAR", ...PHOTO }) }))).toEqual({ saved: true });
    const { avatarId } = await db.user.findUniqueOrThrow({ where: { id: seeker.id } });
    const unused = await uploaded(seeker);
    const keys = [cv.key, await keyOf("image", avatarId!), await keyOf("upload", unused)];
    expect(await Promise.all(keys.map(isStored))).toEqual([true, true, true]);
    const showPhoto = () => imagesRoute.GET(new Request("http://test"), { params: Promise.resolve({ id: avatarId! }) });
    // A shared cache would go on serving the photo after the account is gone
    const shown = await showPhoto();
    expect([shown.status, shown.headers.get("Cache-Control")]).toEqual([200, expect.stringMatching(/^private,/)]);
    await redirectOf(deleteAccount(undefined, form({ password: PASSWORD, confirm: "on" })));
    await settled();
    expect(await Promise.all(keys.map(isStored))).toEqual([false, false, false]);
    expect(await db.upload.count({ where: { userId: seeker.id } })).toBe(0);
    expect((await showPhoto()).status).toBe(404);
  });

  it("later, when storage does not answer now", async () => {
    const seeker = await createSeeker();
    const { key } = await storedResume(seeker);
    await Promise.all(afterResponse);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const remove = vi.spyOn(getStorage(), "remove").mockRejectedValue(new Error("down"));
    await removeResume(form({}));
    await Promise.all(afterResponse);
    expect(await isStored(key)).toBe(true);
    remove.mockRestore();
    log.mockRestore();
    expect((await deleteQueuedFiles()).failed).toBe(false);
    expect(await isStored(key)).toBe(false);
  });
});

describe("moving the old files out of the database", () => {
  it("copies and compares them, can be repeated, and keeps the database's copy", async () => {
    const seeker = await createSeeker();
    const resume = await createResume(seeker, "Old CV");
    const photo = await phonePhoto();
    const image = await db.image.create({ data: { data: photo, mimeType: "image/jpeg", size: photo.byteLength } });
    const show = async () => new Uint8Array(await (await imagesRoute.GET(new Request("http://test"), { params: Promise.resolve({ id: image.id }) })).arrayBuffer());
    expect(await show()).toEqual(photo);
    expect((await checkStoredFiles()).notCopied).toBeGreaterThanOrEqual(2);

    const first = await copyFilesToStorage();
    expect(first.problems).toEqual([]);
    expect(first.copied).toBeGreaterThanOrEqual(2);
    expect(await copyFilesToStorage()).toEqual({ copied: 0, problems: [] });
    const key = await keyOf("image", image.id);
    expect(await stored(key)).toEqual(photo);
    expect(await stored(await keyOf("resume", resume.id))).toEqual(pdf("Old CV"));
    expect((await db.image.findUniqueOrThrow({ where: { id: image.id } })).data).toEqual(photo);
    expect(await db.fileDeletion.findUnique({ where: { storageKey: key! } })).toBeNull();
    expect(await show()).toEqual(photo);

    // The database can hold other files, whose storage was a folder that is gone
    const problems = async () => (await checkStoredFiles()).problems.filter((line) => line.includes(image.id));
    // A damaged or lost copy is found, and the page still has the database's
    await getStorage().write(key!, new Uint8Array(photo.byteLength), "image/jpeg", { overwrite: true });
    expect(await problems()).toEqual([`image ${image.id}: different content in storage`]);
    await getStorage().remove([key!]);
    expect(await problems()).toEqual([`image ${image.id}: missing in storage`]);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await show()).toEqual(photo);
    log.mockRestore();
    await db.image.delete({ where: { id: image.id } });
  });

  it("replaces a copy that was not finished", async () => {
    const resume = await createResume(await createSeeker(), "Again");
    await getStorage().write(`files/resume-${resume.id}.pdf`, new Uint8Array(3), "application/pdf");
    expect((await copyFilesToStorage()).problems).toEqual([]);
    expect(await stored(await keyOf("resume", resume.id))).toEqual(pdf("Again"));
  });

  it("never leaves a row without a file", async () => {
    await expect(db.image.create({ data: { mimeType: "image/png", size: 1 } })).rejects.toThrow();
  });
});

describe("GET /images/{id}?size=", () => {
  const show = async (id: string, query = "") => {
    const response = await imagesRoute.GET(new Request(`http://test/api/images/${id}${query}`), { params: Promise.resolve({ id }) });
    return { type: response.headers.get("Content-Type"), data: new Uint8Array(await response.arrayBuffer()) };
  };
  const inDatabase = async (data: Uint8Array<ArrayBuffer>, mimeType: string) => (await db.image.create({ data: { data, mimeType, size: data.byteLength } })).id;

  it("gives a smaller copy by the shorter side, and the picture itself without a known size", async () => {
    const large = new Uint8Array(await sharp({ create: { width: 1600, height: 1200, channels: 3, background: "#248", noise: { type: "gaussian", mean: 120, sigma: 30 } } }).jpeg().toBuffer());
    const id = await inDatabase(large, "image/jpeg");
    for (const [size, width, height] of [["small", 427, 320], ["medium", 1280, 960]] as const) {
      const { type, data } = await show(id, `?size=${size}`);
      expect([type, data.byteLength < large.byteLength]).toEqual(["image/webp", true]);
      expect(await sharp(data).metadata()).toMatchObject({ width, height });
    }
    for (const query of ["", "?size=huge", "?size=toString"]) expect(await show(id, query)).toEqual({ type: "image/jpeg", data: large });
  });

  it("leaves a picture as it is when it is small already or cannot be opened", async () => {
    const small = new Uint8Array(await sharp({ create: { width: 20, height: 20, channels: 3, background: "#248" } }).webp().toBuffer());
    const broken = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
    expect(await sharp((await show(await inDatabase(small, "image/webp"), "?size=small")).data).metadata()).toMatchObject({ width: 20, height: 20 });
    expect(await show(await inDatabase(broken, "image/jpeg"), "?size=small")).toEqual({ type: "image/jpeg", data: broken });
  });
});
