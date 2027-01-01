import { beforeEach, describe, expect, it } from "vitest";
import { updateApplicationStatus } from "@/lib/application-actions";
import { getEmployerApplication } from "@/lib/application-queries";
import { db } from "@/lib/db";
import { withdrawApplication } from "@/server/services/applications";
import { applicationStatus, createAdmin, createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs, form, redirectOf } from "./request";

describe("who can change an application's status", () => {
  let seeker: Awaited<ReturnType<typeof createSeeker>>;
  let employer: Awaited<ReturnType<typeof createEmployer>>;
  let job: Awaited<ReturnType<typeof createJob>>;
  let application: Awaited<ReturnType<typeof createApplication>>;

  beforeEach(async () => {
    [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
    job = await createJob(employer);
    application = await createApplication(job, seeker);
  });

  const accept = () => updateApplicationStatus(form({ id: application.id, status: "ACCEPTED" }));

  it("lets the job's employer change it", async () => {
    await actAs(employer);
    await accept();
    expect(await applicationStatus(application)).toBe("ACCEPTED");
  });

  it("ignores another employer, who cannot read the application either", async () => {
    const other = await createEmployer();
    await actAs(other);
    await accept();
    expect(await applicationStatus(application)).toBe("NEW");
    expect(await getEmployerApplication(other.id, application.id)).toBeNull();
    expect(await getEmployerApplication(employer.id, application.id)).not.toBeNull();
  });

  it("sends away the applicant, an admin and a visitor", async () => {
    for (const user of [seeker, await createAdmin(), null]) {
      await actAs(user);
      expect(await redirectOf(accept())).toBe("/en");
    }
    expect(await applicationStatus(application)).toBe("NEW");
  });

  it("sends away an employer who was blocked while logged in", async () => {
    await actAs(employer);
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: new Date() } });
    expect(await redirectOf(accept())).toBe("/en");
    expect(await applicationStatus(application)).toBe("NEW");
  });

  it("ignores a status that does not exist", async () => {
    await actAs(employer);
    await updateApplicationStatus(form({ id: application.id, status: "HIRED" }));
    expect(await applicationStatus(application)).toBe("NEW");
  });

  it("keeps a hired worker hired once the job is completed", async () => {
    await actAs(employer);
    await accept();
    await db.job.update({ where: { id: job.id }, data: { status: "COMPLETED" } });
    await updateApplicationStatus(form({ id: application.id, status: "REJECTED" }));
    expect(await applicationStatus(application)).toBe("ACCEPTED");
  });

  it("accepts nobody any more once the job is completed, but still lets the employer reject", async () => {
    await actAs(employer);
    await db.job.update({ where: { id: job.id }, data: { status: "COMPLETED" } });
    await accept();
    expect(await applicationStatus(application)).toBe("NEW");
    expect(await db.notification.count({ where: { applicationId: application.id, type: "APPLICATION_STATUS" } })).toBe(0);
    await updateApplicationStatus(form({ id: application.id, status: "REJECTED" }));
    expect(await applicationStatus(application)).toBe("REJECTED");
  });

  it("neither side can undo a hire once the work began, nor can the employer hire when it is over", async () => {
    await actAs(employer);
    const ago = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);
    const oneDay = await createJob(employer, { employmentType: "ONE_DAY", publishedAt: null, workStart: ago(5), durationHours: 2 });
    const hired = [
      await createApplication(oneDay, seeker, { status: "ACCEPTED", updatedAt: ago(48) }),
      await createApplication(await createJob(employer), seeker, { status: "ACCEPTED", updatedAt: ago(7 * 24 + 1) }),
    ];
    for (const { id } of hired) {
      await updateApplicationStatus(form({ id, status: "REJECTED" }));
      expect(await withdrawApplication(seeker, id)).toMatchObject({ ok: false, code: "CONFLICT" });
      expect(await applicationStatus({ id })).toBe("ACCEPTED");
    }
    const late = await createApplication(oneDay, await createSeeker());
    await updateApplicationStatus(form({ id: late.id, status: "ACCEPTED" }));
    expect(await applicationStatus(late)).toBe("NEW");
  });
});
