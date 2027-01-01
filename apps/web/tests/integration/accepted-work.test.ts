import { beforeEach, describe, expect, it } from "vitest";
import * as withdrawRoute from "@/app/api/v1/me/applications/[id]/withdraw/route";
import * as applicationsRoute from "@/app/api/v1/me/applications/route";
import { getSeekerApplications } from "@/lib/application-queries";
import { db } from "@/lib/db";
import { getActiveJob } from "@/lib/jobs";
import { softDeleteUser } from "@/server/services/account-deletion";
import { callApi, tokenOf } from "./api";
import { createApplication, createEmployer, createJob, createSeeker } from "./data";

const COMPANY_PHONE = "+994507654321";
const JOB_PHONE = "+994501234567";
/** Any of the numbers here. Whole ones only: "994" and a digit is also found in random ids */
const ANY_NUMBER = /994\d{9}/;
/** Ahead: once the work began, a hired person cannot withdraw any more */
const START = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
const APPLICATION_STATUSES = ["NEW", "REVIEWED", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;
const JOB_STATUSES = ["PENDING", "ACTIVE", "CLOSED", "REJECTED", "ARCHIVED", "COMPLETED"] as const;

let seeker: Awaited<ReturnType<typeof createSeeker>>;
let token: string;

beforeEach(async () => {
  seeker = await createSeeker();
  token = await tokenOf(seeker);
});

/** The work as the website and the app get it, which must be the same */
async function workOf(person = seeker, personToken = token) {
  const website = (await getSeekerApplications(person.id)).map(({ work }) => work);
  const { status, json } = await callApi("getMyApplications", applicationsRoute, { token: personToken });
  expect(status).toBe(200);
  expect(json.items.map(({ work }: { work: unknown }) => work)).toEqual(website);
  return website;
}

/** All that the website and the app read for the list of applications, as text */
const everythingAbout = async (person: { id: string }, personToken: string) =>
  JSON.stringify([await getSeekerApplications(person.id), (await callApi("getMyApplications", applicationsRoute, { token: personToken })).json]);

/** Users' numbers are unique, and test files run on one database */
const newOwnerPhone = () => `+99455${String(Math.floor(2_000_000 + Math.random() * 7_999_999))}`;

const oneDayJob = (employer: { companyId: string }) => createJob(employer, { employmentType: "ONE_DAY", workStart: START, durationHours: 5 });

describe.each([
  { kind: "a company", privatePerson: false },
  { kind: "a private person", privatePerson: true },
])("when and where to work for $kind", ({ privatePerson }) => {
  let employer: Awaited<ReturnType<typeof createEmployer>>;
  let job: Awaited<ReturnType<typeof createJob>>;
  let expected: object;

  beforeEach(async () => {
    employer = await createEmployer({ privatePerson });
    await db.company.update({ where: { id: employer.companyId }, data: { address: "Gizli küçə 7", phone: COMPANY_PHONE } });
    job = await oneDayJob(employer);
    const place = await db.location.findUniqueOrThrow({ where: { id: job.locationId }, include: { district: true } });
    expected = { workStart: START.toISOString(), durationHours: 5, place: { district: place.district.slug, locationId: place.id, name: place.name }, contact: { method: "PHONE", phone: COMPANY_PHONE }, employerId: employer.id };
  });

  it("is told to an accepted applicant until the job is completed, and to nobody else", async () => {
    const application = await createApplication(job, seeker);
    for (const status of APPLICATION_STATUSES) {
      await db.application.update({ where: { id: application.id }, data: { status } });
      for (const jobStatus of JOB_STATUSES) {
        await db.job.update({ where: { id: job.id }, data: { status: jobStatus } });
        const told = status === "ACCEPTED" && jobStatus !== "COMPLETED";
        expect(await workOf(), `${status}, job ${jobStatus}`).toEqual([told ? expected : null]);
      }
    }
  });

  it("does not bring back the page of a closed job or say the written address", async () => {
    await createApplication(job, seeker, { status: "ACCEPTED" });
    await db.job.update({ where: { id: job.id }, data: { status: "CLOSED" } });
    expect(await getActiveJob(job.id, seeker)).toBeNull();
    expect(JSON.stringify(await workOf())).not.toContain("Gizli");
    // The address keeps its own rule
    expect((await getSeekerApplications(seeker.id))[0].address).toBe(privatePerson ? "Gizli küçə 7" : null);
  });

  it("goes while the employer is blocked, and when they delete their account", async () => {
    await createApplication(job, seeker, { status: "ACCEPTED" });
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: new Date() } });
    expect(await workOf()).toEqual([null]);
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: null } });
    expect(await workOf()).toEqual([expected]);
    await softDeleteUser(employer.id);
    expect(await workOf()).toEqual([null]);
  });

  it("is not told to another applicant for the same job", async () => {
    const other = await createSeeker();
    await createApplication(job, seeker, { status: "ACCEPTED" });
    await createApplication(job, other, { status: "REVIEWED" });
    expect(await workOf(other, await tokenOf(other))).toEqual([null]);
    expect(await workOf()).toEqual([expected]);
  });

  it("comes with the contact that the employer chose for the job", async () => {
    await createApplication(job, seeker, { status: "ACCEPTED" });
    const chosen = [
      [{ contactMethod: "PHONE", contactPhone: JOB_PHONE }, { method: "PHONE", phone: JOB_PHONE }],
      [{ contactMethod: "WHATSAPP", contactPhone: JOB_PHONE }, { method: "WHATSAPP", phone: JOB_PHONE, url: "https://wa.me/994501234567" }],
      // The company's number is not known to have WhatsApp
      [{ contactMethod: "WHATSAPP", contactPhone: null }, { method: "SITE_ONLY", phone: null }],
      [{ contactMethod: "SITE_ONLY", contactPhone: null }, { method: "SITE_ONLY", phone: null }],
    ] as const;
    for (const status of ["ACTIVE", "CLOSED", "ARCHIVED"] as const) {
      for (const [data, contact] of chosen) {
        await db.job.update({ where: { id: job.id }, data: { ...data, status } });
        expect(await workOf()).toEqual([{ ...expected, contact }]);
      }
    }
  });

  it("says no number for applications only, though the company and its owner have one", async () => {
    await db.user.update({ where: { id: employer.id }, data: { phone: newOwnerPhone() } });
    await db.job.update({ where: { id: job.id }, data: { contactMethod: "SITE_ONLY" } });
    await createApplication(job, seeker, { status: "ACCEPTED" });
    expect(await workOf()).toMatchObject([{ contact: { method: "SITE_ONLY" } }]);
    expect(await everythingAbout(seeker, token)).not.toMatch(ANY_NUMBER);
  });

  it("says no number to anyone who is not accepted", async () => {
    await db.job.update({ where: { id: job.id }, data: { contactPhone: JOB_PHONE } });
    const other = await createSeeker();
    const application = await createApplication(job, other);
    await createApplication(job, seeker, { status: "ACCEPTED" });
    const otherToken = await tokenOf(other);
    for (const status of APPLICATION_STATUSES.filter((status) => status !== "ACCEPTED")) {
      await db.application.update({ where: { id: application.id }, data: { status } });
      expect(await everythingAbout(other, otherToken), status).not.toMatch(ANY_NUMBER);
    }
    // The check itself sees a number where there is one
    expect(await everythingAbout(seeker, token)).toContain(JOB_PHONE);
  });

  it("goes with a withdrawn application", async () => {
    const application = await createApplication(job, seeker, { status: "ACCEPTED" });
    const { json } = await callApi("withdrawApplication", withdrawRoute, { token, params: { id: application.id } });
    expect(json).toMatchObject({ status: "WITHDRAWN", work: null });
    expect(await workOf()).toEqual([null]);
  });
});

it("has no date or hours for a job without them", async () => {
  const job = await createJob(await createEmployer());
  await createApplication(job, seeker, { status: "ACCEPTED" });
  expect(await workOf()).toMatchObject([{ workStart: null, durationHours: null, place: { locationId: job.locationId } }]);
});
