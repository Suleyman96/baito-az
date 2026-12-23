import { describe, expect, it } from "vitest";
import { applyToJob } from "@/lib/application-actions";
import { login } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { getCompany } from "@/lib/companies";
import { db } from "@/lib/db";
import { parseJobFilters } from "@/lib/filters";
import { setUserBlocked } from "@/lib/job-actions";
import { getActiveJob, searchJobs } from "@/lib/jobs";
import { getPublicWorkerProfile } from "@/lib/worker-directory";
import { createAdmin, createEmployer, createJob, createSeeker, PASSWORD } from "./data";
import { actAs, form, keepBrowser, redirectOf } from "./request";

async function setBlocked(user: { id: string }, block: boolean) {
  await actAs(await createAdmin());
  await setUserBlocked(form({ id: user.id, block: block ? "1" : "0" }));
}

const logIn = (email: string, password = PASSWORD) => login(undefined, form({ identifier: email, password }));

describe("blocked users", () => {
  it("are logged out at once and cannot log in until they are unblocked", async () => {
    const user = await createSeeker();
    await actAs(user);
    expect(await getCurrentUser()).toMatchObject({ id: user.id });
    const backToTheirBrowser = keepBrowser();
    await setBlocked(user, true);
    backToTheirBrowser();
    expect(await getCurrentUser()).toBeNull();
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);

    await actAs(null);
    expect((await logIn(user.email))?.errors).toEqual({ form: "blocked" });
    // Someone guessing passwords does not learn that the account exists
    expect((await logIn(user.email, "wrong-password1"))?.errors).toEqual({ form: "invalidCredentials" });
    expect(await getCurrentUser()).toBeNull();

    await setBlocked(user, false);
    await actAs(null);
    expect(await redirectOf(logIn(user.email))).toBe("/en");
    expect(await getCurrentUser()).toMatchObject({ id: user.id });
  });

  it("have their jobs and company hidden, and nobody can apply", async () => {
    const employer = await createEmployer();
    const job = await createJob(employer);
    const listed = async () => (await searchJobs(parseJobFilters({ q: job.title }))).total;
    expect(await listed()).toBe(1);

    await setBlocked(employer, true);
    expect(await listed()).toBe(0);
    expect(await getActiveJob(job.id)).toBeNull();
    expect(await getCompany(employer.companyId)).toBeNull();
    await actAs(await createSeeker());
    expect(await applyToJob(job.id, undefined, form({}))).toEqual({ error: "jobUnavailable" });

    await setBlocked(employer, false);
    expect(await listed()).toBe(1);
  });

  it("have their public work profile hidden", async () => {
    const seeker = await createSeeker();
    await db.workerProfile.create({ data: { userId: seeker.id, visible: true, primaryProfession: "other", district: "zaqatala" } });
    expect(await getPublicWorkerProfile(seeker.id, null)).not.toBeNull();
    await setBlocked(seeker, true);
    expect(await getPublicWorkerProfile(seeker.id, null)).toBeNull();
  });

  it("can only be blocked by an admin, and admins cannot be blocked", async () => {
    const [user, admin] = await Promise.all([createSeeker(), createAdmin()]);
    for (const actor of [await createEmployer(), await createSeeker(), null]) {
      await actAs(actor);
      expect(await redirectOf(setUserBlocked(form({ id: user.id, block: "1" })))).toBe("/en");
    }
    await setBlocked(admin, true);
    const people = await db.user.findMany({ where: { id: { in: [user.id, admin.id] } }, select: { blockedAt: true } });
    expect(people).toEqual([{ blockedAt: null }, { blockedAt: null }]);
  });
});
