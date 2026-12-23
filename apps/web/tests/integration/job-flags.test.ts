import { expect, it } from "vitest";
import { db } from "@/lib/db";
import { getJobFlags } from "@/server/services/job-flags";
import { createApplication, createEmployer, createJob, createSeeker } from "./data";

it("getJobFlags tells what this viewer saved and applied to, and nobody else", async () => {
  const [me, other, employer] = await Promise.all([createSeeker(), createSeeker(), createEmployer()]);
  const [saved, applied, untouched] = [await createJob(employer), await createJob(employer), await createJob(employer)];
  const ids = [saved.id, applied.id, untouched.id];
  await db.savedJob.create({ data: { userId: me.id, jobId: saved.id } });
  const application = await createApplication(applied, me, { status: "REVIEWED" });

  const nothing = { saved: false, application: null };
  expect(Object.fromEntries(await getJobFlags(me, ids))).toEqual({
    [saved.id]: { saved: true, application: null },
    [applied.id]: { saved: false, application: { id: application.id, status: "REVIEWED", createdAt: application.createdAt.toISOString() } },
    [untouched.id]: nothing,
  });
  for (const viewer of [other, employer, null]) expect([...(await getJobFlags(viewer, ids)).values()]).toEqual([nothing, nothing, nothing]);
  expect((await getJobFlags(me, [])).size).toBe(0);
});
