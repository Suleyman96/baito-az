import { describe, expect, it } from "vitest";
import { updateCompany } from "@/lib/auth/account-actions";
import { getCompany } from "@/lib/companies";
import { db } from "@/lib/db";
import { createEmployer } from "./data";
import { actAs, form } from "./request";

const exact = { latitude: "41.627431", longitude: "46.636829" };

describe("the map point of an employer", () => {
  it("is rounded before it is saved for a private person", async () => {
    const employer = await createEmployer({ privatePerson: true });
    await actAs(employer);
    expect(await updateCompany(undefined, form(exact))).toMatchObject({ saved: true });
    expect(await getCompany(employer.companyId)).toMatchObject({ latitude: 41.63, longitude: 46.64 });
  });

  it("stays exact for a company", async () => {
    const employer = await createEmployer();
    const { name } = await db.company.findUniqueOrThrow({ where: { id: employer.companyId } });
    await actAs(employer);
    await updateCompany(undefined, form({ companyName: name, ...exact }));
    expect(await getCompany(employer.companyId)).toMatchObject({ latitude: 41.627431, longitude: 46.636829 });
  });

  it("is refused by the database when it is exact and belongs to a private person", async () => {
    const employer = await createEmployer({ privatePerson: true });
    await expect(db.company.update({ where: { id: employer.companyId }, data: { latitude: 41.627431, longitude: 46.636829 } })).rejects.toThrow("Company_private_point_rounded");
  });
});
