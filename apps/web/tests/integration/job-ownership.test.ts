import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { closeJob, closeOwnJob, completeOwnJob, createJob as postJob, reactivateJob, reopenOwnJob, reviewJob, updateJob } from "@/lib/job-actions";
import { getActiveJob } from "@/lib/jobs";
import { categoryAndPlace, createAdmin, createEmployer, createJob, createSeeker, jobNow } from "./data";
import { actAs, form, redirectOf } from "./request";

let employer: Awaited<ReturnType<typeof createEmployer>>;
let other: Awaited<ReturnType<typeof createEmployer>>;
let edited: FormData;

beforeEach(async () => {
  [employer, other] = await Promise.all([createEmployer(), createEmployer()]);
  const { categoryId, locationId } = await categoryAndPlace();
  edited = form({
    employmentType: "PART_TIME",
    title: "Edited title",
    description: "An edited description",
    categoryId: String(categoryId),
    locationId: String(locationId),
    contactPhone: "050 123 45 67",
  });
});

describe("who can post and edit a job", () => {
  it("makes a new job wait for review", async () => {
    await actAs(employer);
    expect(await redirectOf(postJob(undefined, edited))).toBe("/en/my/jobs?created=1");
    const job = await db.job.findFirstOrThrow({ where: { companyId: employer.companyId } });
    expect(job.status).toBe("PENDING");
    expect(await getActiveJob(job.id)).toBeNull();
  });

  it("lets the owner edit it, which takes it off the site until it is reviewed again", async () => {
    const job = await createJob(employer);
    expect(await getActiveJob(job.id)).not.toBeNull();
    await actAs(employer);
    expect(await redirectOf(updateJob(job.id, undefined, edited))).toBe("/en/my/jobs?updated=1");
    expect(await jobNow(job)).toMatchObject({ title: "Edited title", status: "PENDING" });
    expect(await getActiveJob(job.id)).toBeNull();
  });

  describe("a published job that is edited", () => {
    /** What the form sends when nothing was changed */
    const unchanged = (job: Awaited<ReturnType<typeof createJob>>, changes: Record<string, string> = {}) =>
      form({
        employmentType: job.employmentType, title: job.title, description: job.description, requirements: job.requirements ?? "", categoryId: String(job.categoryId),
        locationId: String(job.locationId), district: edited.get("district") ?? "", contactMethod: job.contactMethod, contactPhone: job.contactPhone ?? "", salaryPeriod: "MONTH", ...changes,
      });
    const published = () => createJob(employer, { contactMethod: "PHONE", contactPhone: "+994501234567", description: "A long enough description of this work.", expiresAt: new Date(Date.now() + 86_400_000) });
    beforeEach(() => actAs(employer));

    it("stays on the site with another pay", async () => {
      const job = await published();
      expect(await redirectOf(updateJob(job.id, undefined, unchanged(job, { salaryMin: "900" })))).toBe("/en/my/jobs?updated=live");
      expect(await jobNow(job)).toMatchObject({ status: "ACTIVE", salaryMin: 900, expiresAt: job.expiresAt });
      expect(await getActiveJob(job.id)).not.toBeNull();
    });

    it.each<Record<string, string>>([{ title: "Another title" }, { description: "Another description of this work, also long." }, { requirements: "Money first" }, { contactPhone: "+994559876543" }, { contactMethod: "SITE_ONLY" }, { employmentType: "FULL_TIME" }])(
      "is read by an admin again with %o", async (change) => {
        const job = await published();
        expect(await redirectOf(updateJob(job.id, undefined, unchanged(job, change)))).toBe("/en/my/jobs?updated=1");
        expect(await jobNow(job)).toMatchObject({ status: "PENDING" });
      });

    it.each(["REJECTED", "CLOSED", "ARCHIVED", "PENDING"] as const)("waits for an admin when it was %s", async (status) => {
      const job = await published();
      await db.job.update({ where: { id: job.id }, data: { status } });
      await redirectOf(updateJob(job.id, undefined, unchanged(job, { salaryMin: "900" })));
      expect(await jobNow(job)).toMatchObject({ status: "PENDING" });
    });
  });

  it("saves the requirements, removes emptied ones, and keeps the text when it is too long", async () => {
    const job = await createJob(employer);
    await actAs(employer);
    edited.set("requirements", " Driving licence\r\nOwn tools ");
    await redirectOf(updateJob(job.id, undefined, edited));
    expect((await jobNow(job)).requirements).toBe("Driving licence\nOwn tools");
    edited.set("requirements", "x".repeat(2001));
    expect(await updateJob(job.id, undefined, edited)).toMatchObject({ errors: { requirements: "requirementsLong" }, values: { requirements: "x".repeat(2001) } });
    edited.set("requirements", "");
    await redirectOf(updateJob(job.id, undefined, edited));
    expect((await jobNow(job)).requirements).toBeNull();
  });

  it("refuses everyone else", async () => {
    const job = await createJob(employer);
    const cases: [{ id: string } | null, string][] = [
      [other, "/en/my/jobs"],
      [await createSeeker(), "/en/jobs/new"],
      [await createAdmin(), "/en/jobs/new"],
      [null, `/en/login?next=${encodeURIComponent(`/en/jobs/${job.id}/edit`)}`],
    ];
    for (const [user, address] of cases) {
      await actAs(user);
      expect(await redirectOf(updateJob(job.id, undefined, edited))).toBe(address);
    }
    expect(await jobNow(job)).toEqual(job);
  });

  it("does not change a completed job", async () => {
    const job = await createJob(employer, { status: "COMPLETED" });
    await actAs(employer);
    expect(await redirectOf(updateJob(job.id, undefined, edited))).toBe("/en/my/jobs");
    expect(await jobNow(job)).toEqual(job);
  });

  it("does not remove an image of someone else's job", async () => {
    const image = { data: new Uint8Array([1]), mimeType: "image/png", size: 1 };
    const [mine, theirs] = await Promise.all([createJob(employer), createJob(other)]);
    const [myImage, theirImage] = await Promise.all([mine, theirs].map((job) => db.image.create({ data: { ...image, jobId: job.id } })));
    edited.append("removeImage", myImage.id);
    edited.append("removeImage", theirImage.id);
    await actAs(employer);
    await redirectOf(updateJob(mine.id, undefined, edited));
    expect(await db.image.findMany({ where: { id: { in: [myImage.id, theirImage.id] } }, select: { id: true } })).toEqual([{ id: theirImage.id }]);
  });
});

describe("who can close, reopen, complete and reactivate a job", () => {
  const actions = [
    { name: "close", run: closeOwnJob, from: "ACTIVE", to: "CLOSED" },
    // Back to review, so closing is not a way around an admin who took the job down
    { name: "reopen", run: reopenOwnJob, from: "CLOSED", to: "PENDING" },
    { name: "complete", run: completeOwnJob, from: "ACTIVE", to: "COMPLETED" },
    { name: "reactivate", run: (data: FormData) => reactivateJob(undefined, data), from: "ARCHIVED", to: "ACTIVE" },
  ] as const;

  it.each(actions)("$name: only the owner", async ({ run, from, to }) => {
    const job = await createJob(employer, { status: from });
    await actAs(other);
    await run(form({ id: job.id }));
    expect((await jobNow(job)).status).toBe(from);

    await actAs(await createSeeker());
    expect(await redirectOf(run(form({ id: job.id })))).toBe("/en/jobs/new");
    await actAs(null);
    expect(await redirectOf(run(form({ id: job.id })))).toContain("/en/login");
    expect((await jobNow(job)).status).toBe(from);

    await actAs(employer);
    await run(form({ id: job.id }));
    expect((await jobNow(job)).status).toBe(to);
  });

  it.each(["PENDING", "REJECTED", "CLOSED"] as const)("does not let the owner publish a %s job without a review", async (status) => {
    const job = await createJob(employer, { status });
    await actAs(employer);
    await reactivateJob(undefined, form({ id: job.id }));
    expect((await jobNow(job)).status).toBe(status);
  });
});

describe("admin decisions", () => {
  it("only an admin approves, rejects or takes down a job", async () => {
    const [pending, active] = await Promise.all([createJob(employer, { status: "PENDING" }), createJob(employer)]);
    for (const user of [employer, await createSeeker(), null]) {
      await actAs(user);
      expect(await redirectOf(reviewJob(form({ id: pending.id, decision: "approve" })))).toBe("/en");
      expect(await redirectOf(closeJob(form({ id: active.id })))).toBe("/en");
    }
    expect((await jobNow(pending)).status).toBe("PENDING");
    expect((await jobNow(active)).status).toBe("ACTIVE");

    await actAs(await createAdmin());
    await reviewJob(form({ id: pending.id, decision: "approve" }));
    await closeJob(form({ id: active.id }));
    expect((await jobNow(pending)).status).toBe("ACTIVE");
    expect((await jobNow(active)).status).toBe("CLOSED");
  });

  it("takes down an archived job, which its employer cannot put back without a review", async () => {
    const job = await createJob(employer, { status: "ARCHIVED", archivedAt: new Date() });
    for (const user of [employer, await createSeeker(), null]) {
      await actAs(user);
      expect(await redirectOf(closeJob(form({ id: job.id })))).toBe("/en");
    }
    expect((await jobNow(job)).status).toBe("ARCHIVED");
    await actAs(await createAdmin());
    await closeJob(form({ id: job.id }));
    expect((await jobNow(job)).status).toBe("CLOSED");

    await actAs(employer);
    await reactivateJob(undefined, form({ id: job.id }));
    expect((await jobNow(job)).status).toBe("CLOSED");
    await reopenOwnJob(form({ id: job.id }));
    expect((await jobNow(job)).status).toBe("PENDING");
  });

  it.each(["PENDING", "REJECTED", "COMPLETED"] as const)("does not close a %s job", async (status) => {
    const job = await createJob(employer, { status });
    await actAs(await createAdmin());
    await closeJob(form({ id: job.id }));
    expect((await jobNow(job)).status).toBe(status);
  });

  it.each(["approve", "reject"])("%s: only the text the admin has read", async (decision) => {
    const job = await createJob(employer, { status: "PENDING" });
    const read = job.updatedAt.toISOString();
    await actAs(await createAdmin());
    // The employer saves the job again while it is open on the admin's screen
    const changed = await db.job.update({ where: { id: job.id }, data: { description: "Something else", updatedAt: new Date(job.updatedAt.getTime() + 1) } });
    await reviewJob(form({ id: job.id, decision, version: read }));
    expect((await jobNow(job)).status).toBe("PENDING");
    await reviewJob(form({ id: job.id, decision, version: changed.updatedAt.toISOString() }));
    expect((await jobNow(job)).status).toBe(decision === "approve" ? "ACTIVE" : "REJECTED");
  });
});
