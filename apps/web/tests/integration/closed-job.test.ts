import { beforeEach, describe, expect, it } from "vitest";
import * as notificationsRoute from "@/app/api/v1/me/notifications/route";
import { getUnseenAnswerCount, markAnswersSeen } from "@/lib/application-queries";
import { db } from "@/lib/db";
import { closeJob, closeOwnJob, completeOwnJob } from "@/lib/job-actions";
import { callApi, tokenOf } from "./api";
import { createAdmin, createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs, form } from "./request";

type Status = "NEW" | "REVIEWED" | "ACCEPTED" | "REJECTED" | "WITHDRAWN";

let employer: Awaited<ReturnType<typeof createEmployer>>;
let job: Awaited<ReturnType<typeof createJob>>;

beforeEach(async () => {
  employer = await createEmployer();
  job = await createJob(employer);
});

async function applicant(status: Status) {
  const seeker = await createSeeker();
  await createApplication(job, seeker, { status });
  return seeker;
}
const toldTo = (user: { id: string }) => db.notification.count({ where: { userId: user.id, type: "JOB_CLOSED", jobId: job.id } });

describe("closing a job", () => {
  it.each([
    ["its employer closes it", closeOwnJob, () => employer],
    ["its employer completes it", completeOwnJob, () => employer],
    ["an admin closes it", closeJob, () => createAdmin()],
  ])("tells those who still wait for an answer when %s, and nobody else", async (_, action, who) => {
    const statuses: Status[] = ["NEW", "REVIEWED", "ACCEPTED", "REJECTED", "WITHDRAWN"];
    const people = await Promise.all(statuses.map(applicant));
    await actAs(await who());
    await action(form({ id: job.id }));
    expect(await Promise.all(people.map(toldTo))).toEqual([1, 1, 0, 0, 0]);
    expect(await db.notification.count({ where: { jobId: job.id, type: "JOB_CLOSED" } })).toBe(2);
  });

  it("tells each of them once, however often it is closed", async () => {
    const seeker = await applicant("NEW");
    await actAs(employer);
    await closeOwnJob(form({ id: job.id }));
    await closeOwnJob(form({ id: job.id }));
    await completeOwnJob(form({ id: job.id }));
    expect(await toldTo(seeker)).toBe(1);
  });

  it("tells nobody when someone else tries", async () => {
    const seeker = await applicant("NEW");
    await actAs(await createEmployer());
    await closeOwnJob(form({ id: job.id }));
    expect(await toldTo(seeker)).toBe(0);
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("ACTIVE");
  });

  it("names the job in the list, and counts as new until the applications are opened", async () => {
    const seeker = await applicant("NEW");
    await actAs(employer);
    await closeOwnJob(form({ id: job.id }));
    const { json } = await callApi("getNotifications", notificationsRoute, { token: await tokenOf(seeker), query: "" });
    expect(json.items).toMatchObject([{ type: "JOB_CLOSED", read: false, actorName: null, job: { id: job.id, title: job.title } }]);
    expect(await getUnseenAnswerCount(seeker.id)).toBe(1);
    await markAnswersSeen(seeker.id);
    expect(await getUnseenAnswerCount(seeker.id)).toBe(0);
  });
});
