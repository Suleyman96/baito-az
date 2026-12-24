import type { ContactMethod } from "@/generated/prisma/enums";
import { beforeEach, describe, expect, it } from "vitest";
import * as companyRoute from "@/app/api/v1/companies/[id]/route";
import * as jobRoute from "@/app/api/v1/jobs/[id]/route";
import * as mapRoute from "@/app/api/v1/jobs/map/route";
import * as jobsRoute from "@/app/api/v1/jobs/route";
import * as applyRoute from "@/app/api/v1/jobs/[id]/applications/route";
import * as savedRoute from "@/app/api/v1/me/saved-jobs/route";
import { getAdminJobs } from "@/lib/admin";
import { getCompany } from "@/lib/companies";
import { db } from "@/lib/db";
import { parseJobFilters } from "@/lib/filters";
import { closeOwnJob, createJob as postJob, reopenOwnJob, updateJob } from "@/lib/job-actions";
import { jobToFormValues } from "@/lib/job-form";
import { getActiveJob, getOwnedJob, searchJobs } from "@/lib/jobs";
import { getSavedJobs } from "@/lib/saved-job-queries";
import { callApi, tokenOf } from "./api";
import { categoryAndPlace, createAdmin, createEmployer, createJob, createResume, createSeeker, jobNow } from "./data";
import { actAs, form, redirectOf } from "./request";

const JOB_PHONE = "+994501234567";
const COMPANY_PHONE = "+994 50 765 43 21";
const newOwnerPhone = () => `+99455${String(Math.floor(2_000_000 + Math.random() * 7_999_999))}`;

let employer: Awaited<ReturnType<typeof createEmployer>>;
let ownerPhone: string;

beforeEach(async () => {
  employer = await createEmployer();
  ownerPhone = newOwnerPhone();
  await db.user.update({ where: { id: employer.id }, data: { phone: ownerPhone } });
  await db.company.update({ where: { id: employer.companyId }, data: { phone: COMPANY_PHONE } });
});

const detail = async (id: string, options: object = {}) => (await callApi("getJob", jobRoute, { params: { id }, ...options })).json;
/** The employer's numbers, however they are written */
const numbersIn = (answer: unknown) => {
  const text = JSON.stringify(answer).replace(/[\s+()-]/g, "");
  return [JOB_PHONE, COMPANY_PHONE, ownerPhone].filter((phone) => text.includes(phone.replace(/\D/g, "").slice(3)));
};

describe("how the public reaches the employer of a job", () => {
  it("is the job's phone, or the company's, with PHONE", async () => {
    const [own, without] = await Promise.all([createJob(employer, { contactPhone: JOB_PHONE }), createJob(employer)]);
    for (const [job, phone] of [[own, JOB_PHONE], [without, COMPANY_PHONE]] as const) {
      expect((await detail(job.id)).contact).toEqual({ method: "PHONE", phone });
      expect((await getActiveJob(job.id))!.contact).toEqual({ method: "PHONE", phone });
    }
  });

  it("is a chat with WHATSAPP, never with the company's number", async () => {
    const [own, without] = await Promise.all([
      createJob(employer, { contactMethod: "WHATSAPP", contactPhone: JOB_PHONE }),
      createJob(employer, { contactMethod: "WHATSAPP" }),
    ]);
    const contact = { method: "WHATSAPP", phone: JOB_PHONE, url: "https://wa.me/994501234567" };
    expect((await detail(own.id)).contact).toEqual(contact);
    expect((await getActiveJob(own.id))!.contact).toEqual(contact);
    expect((await detail(without.id)).contact).toEqual({ method: "SITE_ONLY", phone: null });
  });

  it("is nothing for a PHONE job of an employer without any number for it", async () => {
    await db.company.update({ where: { id: employer.companyId }, data: { phone: null } });
    const job = await createJob(employer);
    expect((await detail(job.id)).contact).toEqual({ method: "SITE_ONLY", phone: null });
  });
});

describe("a job that takes applications only through the site", () => {
  const position = { latitude: 41.63, longitude: 46.64, geoSource: "PIN" as const, geoExact: true };
  const siteOnly = () => createJob(employer, { contactMethod: "SITE_ONLY", ...position });

  it("gives no number of the company or its owner to anyone, on the pages and in the API", async () => {
    const job = await siteOnly();
    const seeker = await createSeeker();
    await db.savedJob.create({ data: { userId: seeker.id, jobId: job.id } });
    const token = await tokenOf(seeker);
    const filter = `companyId=${employer.companyId}`;

    const answers = await Promise.all([
      detail(job.id),
      detail(job.id, { token }),
      callApi("getJobs", jobsRoute, { query: `?${filter}` }).then(({ json }) => json),
      callApi("getJobsMap", mapRoute, { query: `?north=42&south=41&east=47&west=46&${filter}` }).then(({ json }) => json),
      callApi("getSavedJobs", savedRoute, { token }).then(({ json }) => json),
      ...[null, seeker, await createEmployer(), await createAdmin(), employer].map((viewer) => getActiveJob(job.id, viewer)),
      searchJobs(parseJobFilters({ q: job.title })),
      getSavedJobs(seeker.id),
      getCompany(employer.companyId).then((company) => company!.jobs),
    ]);
    for (const answer of answers) {
      expect(JSON.stringify(answer)).toContain(job.id);
      expect(numbersIn(answer)).toEqual([]);
    }
    expect(answers[0].contact).toEqual({ method: "SITE_ONLY", phone: null });
  });

  it("leaves the number on the company's own page, where its owner entered it", async () => {
    await siteOnly();
    expect((await getCompany(employer.companyId))!.phone).toBe(COMPANY_PHONE);
    expect((await callApi("getCompany", companyRoute, { params: { id: employer.companyId } })).json.phone).toBe(COMPANY_PHONE);
  });

  it("can be applied to, with a CV where one is needed", async () => {
    for (const employmentType of ["PART_TIME", "FULL_TIME"] as const) {
      const [job, seeker] = [await createJob(employer, { contactMethod: "SITE_ONLY", employmentType }), await createSeeker()];
      if (employmentType === "FULL_TIME") await createResume(seeker);
      expect((await callApi("apply", applyRoute, { token: await tokenOf(seeker), params: { id: job.id }, body: {} })).status).toBe(201);
    }
  });

  it("still tells an admin how to reach the owner", async () => {
    const job = await createJob(employer, { contactMethod: "SITE_ONLY", status: "PENDING" });
    const { jobs } = await getAdminJobs({ tab: "PENDING", q: job.title });
    expect(jobs).toMatchObject([{ contactMethod: "SITE_ONLY", contactPhone: null, company: { owner: { phone: ownerPhone, email: employer.email } } }]);
  });

  it("cannot be stored with a number", async () => {
    await expect(createJob(employer, { contactMethod: "SITE_ONLY", contactPhone: JOB_PHONE })).rejects.toThrow();
  });
});

describe("choosing the contact in the job form", () => {
  const fields = async (contact: Record<string, string>) => {
    const { categoryId, locationId } = await categoryAndPlace();
    return form({ employmentType: "PART_TIME", title: "Yard cleaning", description: "Clear the yard of leaves", categoryId: String(categoryId), locationId: String(locationId), ...contact });
  };
  const posted = () => db.job.findFirstOrThrow({ where: { companyId: employer.companyId } });
  beforeEach(() => actAs(employer));

  it.each<[ContactMethod | undefined, ContactMethod, string | null]>([
    [undefined, "PHONE", JOB_PHONE],
    ["PHONE", "PHONE", JOB_PHONE],
    ["WHATSAPP", "WHATSAPP", JOB_PHONE],
    // A form sent before the scripts have started still has the hidden number
    ["SITE_ONLY", "SITE_ONLY", null],
  ])("%s is saved as %s with %s", async (chosen, contactMethod, contactPhone) => {
    await redirectOf(postJob(undefined, await fields({ contactPhone: "050 123 45 67", ...(chosen ? { contactMethod: chosen } : {}) })));
    expect(await posted()).toMatchObject({ contactMethod, contactPhone });
  });

  it("needs a number for a phone and for WhatsApp only", async () => {
    for (const contactMethod of ["PHONE", "WHATSAPP"]) {
      for (const contactPhone of ["", "123"]) {
        expect(await postJob(undefined, await fields({ contactMethod, contactPhone }))).toMatchObject({ errors: { contactPhone: "phoneInvalid" }, values: { contactMethod } });
      }
    }
    expect(await redirectOf(postJob(undefined, await fields({ contactMethod: "SITE_ONLY", contactPhone: "123" })))).toBe("/en/my/jobs?created=1");
  });

  it("removes the number when the job is changed to applications only", async () => {
    const job = await createJob(employer, { contactPhone: JOB_PHONE });
    await redirectOf(updateJob(job.id, undefined, await fields({ contactMethod: "SITE_ONLY", contactPhone: JOB_PHONE })));
    expect(await jobNow(job)).toMatchObject({ contactMethod: "SITE_ONLY", contactPhone: null });
  });

  it.each<[ContactMethod, string | null]>([["PHONE", JOB_PHONE], ["WHATSAPP", JOB_PHONE], ["SITE_ONLY", null]])("%s is kept when the job is reopened, edited or copied", async (contactMethod, contactPhone) => {
    const job = await createJob(employer, { contactMethod, contactPhone });
    await closeOwnJob(form({ id: job.id }));
    await reopenOwnJob(form({ id: job.id }));
    expect(await jobNow(job)).toMatchObject({ status: "PENDING", contactMethod, contactPhone });

    const stored = (await getOwnedJob(employer.id, job.id))!;
    await redirectOf(updateJob(job.id, undefined, form(jobToFormValues(stored))));
    expect(await jobNow(job)).toMatchObject({ contactMethod, contactPhone });
    await redirectOf(postJob(undefined, form(jobToFormValues(stored, { copy: true }))));
    expect(await db.job.findFirstOrThrow({ where: { companyId: employer.companyId, id: { not: job.id } } })).toMatchObject({ contactMethod, contactPhone });
  });
});
