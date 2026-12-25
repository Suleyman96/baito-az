import { describe, expect, it } from "vitest";
import * as imagesRoute from "@/app/api/images/[id]/route";
import * as resumesRoute from "@/app/api/resumes/[id]/route";
import * as jobsRoute from "@/app/api/v1/jobs/route";
import * as avatarRoute from "@/app/api/v1/me/avatar/route";
import * as pushTokenRoute from "@/app/api/v1/me/push-token/route";
import * as reportsRoute from "@/app/api/v1/reports/route";
import * as workersRoute from "@/app/api/v1/workers/route";
import { callApi, tokenOf } from "./api";
import { createSeeker } from "./data";
import { actAs } from "./request";

// PostgreSQL text cannot hold a zero character. A request with one is a wrong request, not an error of ours.
const refused = { status: 422, code: "VALIDATION" };

describe("a zero character", () => {
  it("in a search is refused", async () => {
    expect(await callApi("getJobs", jobsRoute, { query: "?q=a%00b" })).toMatchObject(refused);
    expect(await callApi("getWorkers", workersRoute, { query: "?q=a%00b" })).toMatchObject(refused);
  });

  it("in a JSON body is refused", async () => {
    const token = await tokenOf(await createSeeker());
    expect(await callApi("setAvatar", avatarRoute, { token, body: { uploadId: "a\0b" } })).toMatchObject(refused);
    expect(await callApi("createReport", reportsRoute, { token, body: { targetType: "JOB", targetId: "a\0b", reason: "SPAM" } })).toMatchObject(refused);
    expect(await callApi("setPushToken", pushTokenRoute, { token, body: { token: "ExpoPushToken[a\0b]", platform: "ios", locale: "az" } })).toMatchObject(refused);
  });

  it("in the address of a picture or a CV finds nothing", async () => {
    await actAs(await createSeeker());
    for (const { GET } of [imagesRoute, resumesRoute]) {
      expect((await GET(new Request("http://test"), { params: Promise.resolve({ id: "a\0b" }) })).status).toBe(404);
    }
  });
});
