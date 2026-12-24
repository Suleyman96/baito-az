import { describe, expect, it } from "vitest";
import * as avatarRoute from "@/app/api/v1/me/avatar/route";
import * as meRoute from "@/app/api/v1/me/route";
import * as profileRoute from "@/app/api/v1/me/worker-profile/route";
import * as resumeRoute from "@/app/api/v1/me/resume/route";
import { deleteAccount } from "@/lib/auth/account-actions";
import { DELETED_USER_NAME } from "@/lib/auth/deleted-user";
import { getSeekerApplications } from "@/lib/application-queries";
import { db } from "@/lib/db";
import { getReceivedOffers } from "@/lib/job-offer-queries";
import { deleteQueuedFiles } from "@/server/services/files";
import { callApi, tokenOf } from "./api";
import { createAdmin, createApplication, createEmployer, createJob, createSeeker, jobNow, PASSWORD } from "./data";
import { actAs, afterResponse, form } from "./request";
import { isStored, keyOf, PHOTO, phonePhoto, uploaded } from "./upload";

const remove = (token: string | undefined, body: object = { confirm: true, password: PASSWORD }) => callApi("deleteMe", meRoute, { token, body });

describe("DELETE /me", () => {
  it("needs a login, the confirmation and the right password, and is not for admins", async () => {
    const [seeker, admin] = [await createSeeker(), await createAdmin()];
    const token = await tokenOf(seeker);
    expect(await remove(undefined)).toMatchObject({ status: 401 });
    expect(await remove(token, { confirm: false, password: PASSWORD })).toMatchObject({ status: 422 });
    expect(await remove(token, { confirm: true, password: "wrong-password1" })).toMatchObject({ fields: { password: "currentPasswordWrong" } });
    // Not in the app, which admins cannot use, and not on the website
    expect(await remove(await tokenOf(admin))).toMatchObject({ status: 401 });
    await actAs(admin);
    expect(await deleteAccount(undefined, form({ confirm: "on", password: PASSWORD }))).toMatchObject({ errors: { form: "deleteNotAllowed" } });
    const people = await db.user.findMany({ where: { id: { in: [seeker.id, admin.id] } }, select: { deletedAt: true } });
    expect(people).toEqual([{ deletedAt: null }, { deletedAt: null }]);
  });

  it("deletes a job seeker's profile, files and logins, and keeps the application", async () => {
    const seeker = await createSeeker();
    const [token, otherPhone] = [await tokenOf(seeker), await tokenOf(seeker)];
    await callApi("setAvatar", avatarRoute, { token, body: { uploadId: await uploaded(seeker, await phonePhoto(), { purpose: "AVATAR", ...PHOTO }) } });
    await callApi("setResume", resumeRoute, { token, body: { uploadId: await uploaded(seeker) } });
    const work = await uploaded(seeker, await phonePhoto(), { purpose: "PORTFOLIO", ...PHOTO });
    await callApi("saveWorkerProfile", profileRoute, { token, body: { name: "Test Person", phone: `+99470${Math.floor(1_000_000 + Math.random() * 8_999_999)}`, primaryProfession: "waiter", district: "zaqatala", workTypes: ["PART_TIME"], visible: true, portfolioUploadIds: [work], currentPassword: PASSWORD } });
    const unused = await uploaded(seeker);
    const { avatarId, resumeId, workerProfile } = await db.user.findUniqueOrThrow({ where: { id: seeker.id }, include: { workerProfile: { include: { portfolio: true } } } });
    const application = await createApplication(await createJob(await createEmployer()), seeker, { resumeId });
    const keys = [await keyOf("image", avatarId!), await keyOf("resume", resumeId!), await keyOf("image", workerProfile!.portfolio[0].id), await keyOf("upload", unused)];
    expect(await Promise.all(keys.map(isStored))).toEqual([true, true, true, true]);

    expect(await remove(token)).toMatchObject({ status: 204 });
    await Promise.all(afterResponse);
    await deleteQueuedFiles();
    expect(await Promise.all(keys.map(isStored))).toEqual([false, false, false, false]);
    for (const old of [token, otherPhone]) expect(await callApi("getMe", meRoute, { token: old })).toMatchObject({ status: 401 });
    expect(await db.user.findUniqueOrThrow({ where: { id: seeker.id }, include: { workerProfile: true } })).toMatchObject({ name: DELETED_USER_NAME, email: null, phone: null, avatarId: null, resumeId: null, workerProfile: null });
    expect(await db.application.findUniqueOrThrow({ where: { id: application.id } })).toMatchObject({ resumeId: null });
  });

  it("closes an employer's open jobs", async () => {
    const employer = await createEmployer();
    const job = await createJob(employer, { contactPhone: "+994501112233" });
    expect(await remove(await tokenOf(employer))).toMatchObject({ status: 204 });
    expect(await jobNow(job)).toMatchObject({ status: "CLOSED", contactPhone: null, latitude: null });
  });

  it("leaves no name of a private employer for the people they worked with", async () => {
    const [employer, seeker] = await Promise.all([createEmployer({ privatePerson: true }), createSeeker()]);
    await createApplication(await createJob(employer), seeker);
    await db.jobOffer.create({ data: { employerId: employer.id, workerId: seeker.id, message: "Come and work", status: "ACCEPTED", respondedAt: new Date() } });
    expect(await remove(await tokenOf(employer))).toMatchObject({ status: 204 });
    const [applications, offers] = [await getSeekerApplications(seeker.id), await getReceivedOffers(seeker.id)];
    expect(applications[0].job.company.name).toBe(DELETED_USER_NAME);
    expect(offers[0].employer.company?.name).toBe(DELETED_USER_NAME);
  });
});
