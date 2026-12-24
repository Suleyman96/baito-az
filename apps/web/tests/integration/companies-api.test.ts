import { describe, expect, it } from "vitest";
import * as companyRoute from "@/app/api/v1/companies/[id]/route";
import * as companiesRoute from "@/app/api/v1/companies/route";
import { getCompaniesWithJobs } from "@/lib/companies";
import { db } from "@/lib/db";
import { callApi } from "./api";
import { createApplication, createEmployer, createJob, createSeeker } from "./data";

const list = (query = "") => callApi("getCompanies", companiesRoute, { query });
const detail = (id: string) => callApi("getCompany", companyRoute, { params: { id } });

async function allCompanies(limit: number) {
  const ids: string[] = [];
  for (let cursor: string | null = ""; cursor !== null; ) {
    const { json } = await list(`?limit=${limit}${cursor && `&cursor=${cursor}`}`);
    ids.push(...json.items.map(({ id }: { id: string }) => id));
    cursor = json.nextCursor;
  }
  return ids;
}

describe("GET /companies", () => {
  it("lists the companies that hire now, in the website's order, each once", async () => {
    const [one, two, none, closed, blocked] = await Promise.all([1, 2, 3, 4, 5].map(() => createEmployer()));
    await Promise.all([createJob(one), createJob(two), createJob(two), createJob(closed, { status: "CLOSED" }), createJob(blocked)]);
    await db.user.update({ where: { id: blocked.id }, data: { blockedAt: new Date() } });

    const ids = await allCompanies(2);
    expect(ids).toEqual((await getCompaniesWithJobs()).map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.indexOf(two.companyId)).toBeLessThan(ids.indexOf(one.companyId));
    for (const { companyId } of [none, closed, blocked]) expect(ids).not.toContain(companyId);
    expect(await list("?cursor=abc")).toMatchObject({ status: 422, fields: { cursor: "invalid" } });
  });
});

describe("GET /companies/{id}", () => {
  it("shows a company with its address, links, rating and reviews", async () => {
    const [employer, seeker] = await Promise.all([createEmployer(), createSeeker()]);
    await db.company.update({ where: { id: employer.companyId }, data: { address: "Nizami 1", latitude: 41.6325, longitude: 46.6412 } });
    await db.user.update({ where: { id: employer.id }, data: { instagram: "shop" } });
    const [job, done] = await Promise.all([createJob(employer), createJob(employer, { status: "COMPLETED" })]);
    await createApplication(done, seeker, { status: "ACCEPTED" });
    await db.review.create({ data: { jobId: done.id, authorId: seeker.id, subjectId: employer.id, rating: 4, comment: "Yaxşı idi" } });
    const { json, cache } = await detail(employer.companyId);
    expect(json).toMatchObject({
      ownerId: employer.id,
      jobCount: 1,
      address: "Nizami 1",
      position: { latitude: 41.6325, longitude: 46.6412, approximate: false },
      rating: { average: 4, count: 1 },
      socialLinks: [{ kind: "instagram" }],
      reviews: [{ rating: 4, jobTitle: done.title, author: { id: seeker.id, company: null } }],
    });
    expect(json.districts).toHaveLength(1);
    expect(cache).toBe("private, max-age=60");
    // It stays when it does not hire at the moment
    await db.job.update({ where: { id: job.id }, data: { status: "CLOSED" } });
    expect((await detail(employer.companyId)).json).toMatchObject({ jobCount: 0, districts: [] });
  });

  it("hides a private person's street address and shows only the rounded point", async () => {
    const person = await createEmployer({ privatePerson: true });
    await db.company.update({ where: { id: person.companyId }, data: { address: "Gizli küçə 5", latitude: 41.63, longitude: 46.64 } });
    const { json } = await detail(person.companyId);
    expect(json).toMatchObject({ isPrivatePerson: true, address: null, position: { latitude: 41.63, longitude: 46.64, approximate: true } });
    expect(JSON.stringify(json)).not.toContain("Gizli");
  });

  it("is not found for blocked and deleted owners", async () => {
    const employer = await createEmployer();
    for (const gone of [{ blockedAt: new Date() }, { blockedAt: null, deletedAt: new Date() }]) {
      await db.user.update({ where: { id: employer.id }, data: gone });
      expect((await detail(employer.companyId)).status).toBe(404);
    }
    expect((await detail("nothing")).status).toBe(404);
  });
});
