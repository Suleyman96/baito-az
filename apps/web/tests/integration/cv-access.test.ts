import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/resumes/[id]/route";
import { db } from "@/lib/db";
import { removeResume, uploadResume } from "@/lib/resume-actions";
import { createAdmin, createApplication, createEmployer, createJob, createResume, createSeeker, pdf } from "./data";
import { actAs, form } from "./request";

const download = (id: string) => GET(new Request(`http://localhost/api/resumes/${id}`), { params: Promise.resolve({ id }) });

async function statusFor(user: { id: string } | null, resumeId: string) {
  await actAs(user);
  return (await download(resumeId)).status;
}

describe("who can download a CV", () => {
  let seeker: Awaited<ReturnType<typeof createSeeker>>;
  let employer: Awaited<ReturnType<typeof createEmployer>>;
  let resume: Awaited<ReturnType<typeof createResume>>;

  beforeEach(async () => {
    [seeker, employer] = await Promise.all([createSeeker(), createEmployer()]);
    resume = await createResume(seeker);
    await createApplication(await createJob(employer), seeker, { resumeId: resume.id });
  });

  it("gives the file to its owner, privately", async () => {
    await actAs(seeker);
    const response = await download(resume.id);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(pdf("My CV"));
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("gives it to the employer it was sent to and to an admin", async () => {
    expect(await statusFor(employer, resume.id)).toBe(200);
    expect(await statusFor(await createAdmin(), resume.id)).toBe(200);
  });

  it("answers 404 to a visitor, another job seeker and another employer", async () => {
    const otherEmployer = await createEmployer();
    // This employer has jobs and applications too, only not from this person
    await createApplication(await createJob(otherEmployer), await createSeeker());
    expect(await statusFor(null, resume.id)).toBe(404);
    expect(await statusFor(await createSeeker(), resume.id)).toBe(404);
    expect(await statusFor(otherEmployer, resume.id)).toBe(404);
  });

  it("answers 404 to an employer this person applied to without a CV", async () => {
    const other = await createEmployer();
    await createApplication(await createJob(other), seeker);
    expect(await statusFor(other, resume.id)).toBe(404);
  });

  it("answers the same for a CV that does not exist", async () => {
    await actAs(await createEmployer());
    const [missing, forbidden] = await Promise.all([download("missing"), download(resume.id)]);
    expect([missing.status, await missing.text()]).toEqual([forbidden.status, await forbidden.text()]);
  });

  it("stops for an expired session and for a blocked employer", async () => {
    await actAs(employer);
    expect((await download(resume.id)).status).toBe(200);
    await db.session.updateMany({ where: { userId: employer.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await download(resume.id)).status).toBe(404);

    await actAs(employer);
    await db.user.update({ where: { id: employer.id }, data: { blockedAt: new Date() } });
    expect((await download(resume.id)).status).toBe(404);
  });

  it("keeps the sent CV for the employer after it is replaced, and does not show them the new one", async () => {
    await actAs(seeker);
    expect(await uploadResume(undefined, form({ resume: new File([pdf("New CV")], "new.pdf") }))).toEqual({ saved: true });
    const { resumeId: newId } = await db.user.findUniqueOrThrow({ where: { id: seeker.id } });
    expect(newId).not.toBe(resume.id);
    expect(await statusFor(employer, resume.id)).toBe(200);
    expect(await statusFor(employer, newId!)).toBe(404);
  });

  it("removes a CV that was never sent from the database", async () => {
    const other = await createSeeker();
    const unsent = await createResume(other);
    await actAs(other);
    await removeResume(form({}));
    expect(await db.resume.count({ where: { id: unsent.id } })).toBe(0);
  });
});
