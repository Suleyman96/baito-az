import { beforeEach, describe, expect, it } from "vitest";
import { getSeekerApplications } from "@/lib/application-queries";
import { getCompany } from "@/lib/companies";
import { db } from "@/lib/db";
import { getActiveJob } from "@/lib/jobs";
import { createAdmin, createApplication, createEmployer, createJob, createSeeker } from "./data";

const ADDRESS = "Gizli küçə 7, Car";
type Person = Parameters<typeof getCompany>[1];

describe("a private person's written address", () => {
  let employer: Awaited<ReturnType<typeof createEmployer>>;
  let job: Awaited<ReturnType<typeof createJob>>;
  let seeker: Awaited<ReturnType<typeof createSeeker>>;

  beforeEach(async () => {
    [employer, seeker] = await Promise.all([createEmployer({ privatePerson: true }), createSeeker()]);
    await db.company.update({ where: { id: employer.companyId }, data: { address: ADDRESS } });
    job = await createJob(employer);
  });

  const onPages = async (viewer?: Person) => {
    const [jobPage, companyPage] = await Promise.all([getActiveJob(job.id, viewer), getCompany(employer.companyId, viewer)]);
    return { job: jobPage!.company.address, company: companyPage!.address };
  };
  const withApplication = async (person = seeker) => (await getSeekerApplications(person.id)).map(({ address }) => address);
  const answer = (status: "NEW" | "REVIEWED" | "ACCEPTED" | "REJECTED") => db.application.updateMany({ where: { jobId: job.id, userId: seeker.id }, data: { status } });
  const setJob = (status: "CLOSED" | "ARCHIVED" | "COMPLETED") => db.job.update({ where: { id: job.id }, data: { status } });

  it("is nowhere in what visitors, other job seekers and other employers get", async () => {
    for (const viewer of [undefined, null, await createSeeker(), await createEmployer(), await createEmployer({ privatePerson: true })]) {
      expect(await onPages(viewer)).toEqual({ job: null, company: null });
      expect(JSON.stringify([await getActiveJob(job.id, viewer), await getCompany(employer.companyId, viewer)])).not.toContain(ADDRESS);
    }
  });

  it("is shown to the person themselves and to admins", async () => {
    for (const viewer of [employer, await createAdmin()]) expect(await onPages(viewer)).toEqual({ job: ADDRESS, company: ADDRESS });
  });

  it("is shown to an applicant only while they are accepted, on that job and with the application", async () => {
    await createApplication(job, seeker);
    for (const status of ["NEW", "REVIEWED", "REJECTED"] as const) {
      await answer(status);
      expect(await onPages(seeker)).toEqual({ job: null, company: null });
      expect(await withApplication()).toEqual([null]);
    }
    await answer("ACCEPTED");
    expect(await onPages(seeker)).toEqual({ job: ADDRESS, company: null });
    expect(await withApplication()).toEqual([ADDRESS]);

    // Not on this person's other jobs, and not for another applicant
    const [otherJob, other] = [await createJob(employer), await createSeeker()];
    expect((await getActiveJob(otherJob.id, seeker))!.company.address).toBeNull();
    await createApplication(job, other);
    expect(await onPages(other)).toEqual({ job: null, company: null });
    expect(await withApplication(other)).toEqual([null]);

    await answer("REJECTED");
    expect(await onPages(seeker)).toEqual({ job: null, company: null });
  });

  it("stays with the accepted application when the job closes, and goes when it is completed or the person is blocked", async () => {
    await createApplication(job, seeker, { status: "ACCEPTED" });
    for (const status of ["CLOSED", "ARCHIVED"] as const) {
      await setJob(status);
      expect(await withApplication()).toEqual([ADDRESS]);
    }
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: new Date() } });
    expect(await withApplication()).toEqual([null]);
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: null } });
    await setJob("COMPLETED");
    expect(await withApplication()).toEqual([null]);
  });

  it("does not change anything for a company", async () => {
    const company = await createEmployer();
    await db.company.update({ where: { id: company.companyId }, data: { address: ADDRESS } });
    const companyJob = await createJob(company);
    expect((await getActiveJob(companyJob.id))!.company.address).toBe(ADDRESS);
    expect((await getCompany(company.companyId))!.address).toBe(ADDRESS);
    await createApplication(companyJob, seeker, { status: "ACCEPTED" });
    expect(await withApplication()).toEqual([null]);
  });
});
