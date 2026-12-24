import type { WorkerProfileBody } from "@baito/contracts";
import { describe, expect, it } from "vitest";
import * as meRoute from "@/app/api/v1/me/route";
import * as profileRoute from "@/app/api/v1/me/worker-profile/route";
import { db } from "@/lib/db";
import { saveWorkerProfile } from "@/lib/worker-profile-actions";
import { softDeleteUser } from "@/server/services/account-deletion";
import { deleteQueuedFiles } from "@/server/services/files";
import { LIMITS } from "@/server/services/rate-limit";
import { callApi, tokenOf } from "./api";
import { createEmployer, createSeeker, PASSWORD } from "./data";
import { actAs, afterResponse, form } from "./request";
import { isStored, keyOf, PHOTO, phonePhoto, uploaded } from "./upload";

let lastPhone = Math.floor(Math.random() * 8_000_000) + 1_000_000;
const newPhone = () => `+99450${lastPhone++}`;
const body = (change: Partial<WorkerProfileBody> = {}): WorkerProfileBody => ({
  name: "Test Person", phone: newPhone(), primaryProfession: "waiter", district: "zaqatala", workTypes: ["PART_TIME"], visible: true, currentPassword: PASSWORD, ...change,
});
const save = async (user: { id: string }, data: unknown) => callApi("saveWorkerProfile", profileRoute, { token: await tokenOf(user), body: data });
const row = (user: { id: string }) => db.workerProfile.findUniqueOrThrow({ where: { userId: user.id }, include: { portfolio: { orderBy: { position: "asc" } } } });
const photo = async (user: { id: string }) => uploaded(user, await phonePhoto(), { purpose: "PORTFOLIO", ...PHOTO });

describe("PUT /me/worker-profile", () => {
  it("makes the profile, replaces all of it the next time, and answers with the account", async () => {
    const seeker = await createSeeker();
    const phone = newPhone();
    const first = await save(seeker, body({ phone, bio: "Hello", availableFrom: "2027-02-01", availableDays: ["SUN", "MON"], expectedPay: { amount: 900, period: "MONTH" }, skills: ["first_aid", "not_a_skill"], socialLinks: { instagram: "@test.person" } }));
    expect(first.status).toBe(200);
    expect(first.json).toMatchObject({ phone, socialLinks: { instagram: expect.stringContaining("test.person") }, workerProfile: { bio: "Hello", availableFrom: "2027-02-01", availableDays: ["MON", "SUN"], skills: ["first_aid"], expectedPay: { amount: 900, period: "MONTH" }, place: { district: "zaqatala" } } });

    const second = await save(seeker, body({ phone }));
    expect(second.json).toMatchObject({ socialLinks: { instagram: null }, workerProfile: { bio: null, availableFrom: null, availableDays: [], skills: [], expectedPay: { amount: null } } });
    expect(await db.workerProfile.count({ where: { userId: seeker.id } })).toBe(1);
  });

  it("keeps the older weekday and weekend fields in step with the days", async () => {
    const seeker = await createSeeker();
    const answers = [];
    for (const availableDays of [["WED"], ["SAT"], ["FRI", "SUN"], []] as WorkerProfileBody["availableDays"][]) {
      expect((await save(seeker, body({ availableDays }))).status).toBe(200);
      const { availableWeekdays, availableWeekends } = await row(seeker);
      answers.push([availableWeekdays, availableWeekends]);
    }
    expect(answers).toEqual([[true, false], [false, true], [true, true], [false, false]]);
  });

  it("refuses other roles, a taken phone, a village of another district and unknown codes", async () => {
    const [seeker, other, employer] = await Promise.all([createSeeker(), createSeeker(), createEmployer()]);
    expect(await callApi("saveWorkerProfile", profileRoute, { body: body() })).toMatchObject({ status: 401 });
    expect(await save(employer, body())).toMatchObject({ status: 403 });
    const taken = newPhone();
    await save(other, body({ phone: taken }));
    expect(await save(seeker, body({ phone: taken }))).toMatchObject({ status: 409, fields: { phone: "phoneTaken" } });
    const elsewhere = await db.location.findFirstOrThrow({ where: { district: { slug: { not: "zaqatala" } } } });
    expect(await save(seeker, body({ locationId: elsewhere.id }))).toMatchObject({ status: 422, fields: { locationId: "locationInvalid" } });
    expect(await save(seeker, body({ primaryProfession: "astronaut_x" }))).toMatchObject({ status: 422, fields: { primaryProfession: "professionRequired" } });
    expect(await save(seeker, body({ socialLinks: { instagram: "https://evil.example/x" } }))).toMatchObject({ status: 422, fields: { instagram: "socialInvalid" } });
    expect(await db.workerProfile.count({ where: { userId: seeker.id } })).toBe(0);
  });

  it("cannot be used to find out which numbers are registered", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const [own, taken] = [newPhone(), newPhone()];
    await save(other, body({ phone: taken }));
    await save(seeker, body({ phone: own }));
    for (let i = 1; i < LIMITS.contactChange.max; i++) expect((await save(seeker, body({ phone: taken }))).status).toBe(409);
    expect(await save(seeker, body({ phone: newPhone() }))).toMatchObject({ status: 429, fields: { form: "tooManyRequests" } });
    await actAs(seeker);
    const typed = { name: "Test Person", primaryProfession: "waiter", district: "zaqatala", workTypes: "PART_TIME", currentPassword: PASSWORD };
    expect(await saveWorkerProfile(undefined, form({ ...typed, phone: taken }))).toMatchObject({ errors: { phone: "tooManyRequests" } });
    // Saving the rest of the profile is not limited
    expect((await save(seeker, body({ phone: own, bio: "Still works" }))).status).toBe(200);
  });

  it("adds, keeps and deletes work photos with their files", async () => {
    const seeker = await createSeeker();
    await save(seeker, body({ portfolioUploadIds: [await photo(seeker), await photo(seeker)] }));
    const [first, second] = (await row(seeker)).portfolio;
    const keys = [await keyOf("image", first.id), await keyOf("image", second.id)];
    const answer = await save(seeker, body({ portfolioImageIds: [second.id], portfolioUploadIds: [await photo(seeker)] }));
    expect(answer.json.workerProfile.portfolio).toHaveLength(2);
    expect((await row(seeker)).portfolio[0].id).toBe(second.id);
    await Promise.all(afterResponse);
    await deleteQueuedFiles();
    expect(await Promise.all(keys.map(isStored))).toEqual([false, true]);
  });

  it("does not take someone else's upload or photo, or more than five photos", async () => {
    const [seeker, other] = await Promise.all([createSeeker(), createSeeker()]);
    const theirs = await photo(other);
    expect(await save(seeker, body({ portfolioUploadIds: [theirs] }))).toMatchObject({ status: 422 });
    await save(other, body({ portfolioUploadIds: [theirs] }));
    const [image] = (await row(other)).portfolio;
    expect((await save(seeker, body({ portfolioImageIds: [image.id] }))).json.workerProfile.portfolio).toEqual([]);
    expect((await row(other)).portfolio).toHaveLength(1);

    const five = await Promise.all(Array.from({ length: 5 }, () => photo(seeker)));
    await save(seeker, body({ portfolioUploadIds: five }));
    const kept = (await row(seeker)).portfolio.map(({ id }) => id);
    expect(await save(seeker, body({ portfolioImageIds: kept, portfolioUploadIds: [await photo(seeker)] }))).toMatchObject({ status: 422, fields: { portfolioUploadIds: "imagesTooMany" } });
    expect((await row(seeker)).portfolio).toHaveLength(5);
  });

  it("does not bring a deleted account's profile back", async () => {
    const seeker = await createSeeker();
    const token = await tokenOf(seeker);
    await softDeleteUser(seeker.id);
    expect(await callApi("saveWorkerProfile", profileRoute, { token, body: body() })).toMatchObject({ status: 401 });
    expect(await callApi("getMe", meRoute, { token })).toMatchObject({ status: 401 });
  });
});

describe("the website's profile form", () => {
  const fields = () => ({ name: "Test Person", phone: newPhone(), primaryProfession: "waiter", district: "zaqatala", workTypes: "PART_TIME", expectedPayPeriod: "MONTH", workplace: "ONSITE", visible: "on", currentPassword: PASSWORD });

  it("sets whole weeks, and keeps exact days from the app while the answer fits them", async () => {
    const seeker = await createSeeker();
    await actAs(seeker);
    expect(await saveWorkerProfile(undefined, form({ ...fields(), availableWeekdays: "on" }))).toMatchObject({ errors: {}, saved: true });
    expect((await row(seeker)).availableDays).toEqual(["MON", "TUE", "WED", "THU", "FRI"]);

    await save(seeker, body({ availableDays: ["TUE", "SUN"] }));
    await saveWorkerProfile(undefined, form({ ...fields(), availableWeekdays: "on", availableWeekends: "on" }));
    expect((await row(seeker)).availableDays).toEqual(["TUE", "SUN"]);
    await saveWorkerProfile(undefined, form({ ...fields(), availableWeekends: "on" }));
    expect(await row(seeker)).toMatchObject({ availableDays: ["SUN"], availableWeekdays: false, availableWeekends: true });
  });
});
