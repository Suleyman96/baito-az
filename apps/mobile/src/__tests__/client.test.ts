import { examples } from "@baito/contracts/examples";

import { createApiClient } from "@/api/client";
import { appVersion } from "@/api/config";
import { ApiError, errorText, readErrorResponse, type ApiErrorCode } from "@/api/errors";
import { dictionaries } from "@/i18n";

const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
const onSessionEnded = jest.fn(async () => undefined);
const onUpdateRequired = jest.fn();
let token: string | null = null;

const createClient = (timeoutMs?: number) =>
  createApiClient({
    baseUrl: "https://api.test",
    getToken: async () => token,
    getLanguage: () => "ru",
    onSessionEnded,
    onUpdateRequired,
    timeoutMs,
  });

const answer = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : typeof body === "string" ? body : JSON.stringify(body), { status, headers });
const failure = (code: string, fields?: Record<string, string>) => ({ error: { code, fields, requestId: "r-1" } });
const sentHeaders = (call = 0) => fetchMock.mock.calls[call]?.[1].headers as Record<string, string>;

async function catchError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw new Error(`Expected an ApiError, got ${String(error)}`);
  return error;
}

beforeEach(() => {
  jest.clearAllMocks();
  token = null;
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe("requests", () => {
  it("sends the path, filters, language and app version, and no cookies", async () => {
    fetchMock.mockResolvedValue(answer(200, examples.getJobs));
    const page = await createClient()("getJobs", { query: { types: ["ONE_DAY"], districts: ["qax", "sheki"] } });

    expect(page).toEqual(examples.getJobs);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/v1/jobs?types=ONE_DAY&districts=qax%2Csheki");
    expect(init.credentials).toBe("omit");
    expect(sentHeaders()).toMatchObject({ "Accept-Language": "ru", "X-App-Version": appVersion, "X-App-Platform": "ios" });
    expect(sentHeaders()).not.toHaveProperty("Authorization");
  });

  it("sends the token only where the contract uses it", async () => {
    token = "secret-token";
    fetchMock.mockImplementation(async (url) => answer(200, url.endsWith("/config") ? examples.getConfig : examples.getSessions));
    const api = createClient();
    await api("getConfig");
    await api("getSessions");
    expect(sentHeaders(0)).not.toHaveProperty("Authorization");
    expect(sentHeaders(1).Authorization).toBe("Bearer secret-token");
  });

  it("sends the position rounded, in its header and nowhere else", async () => {
    fetchMock.mockImplementation(async () => answer(200, examples.getJobs));
    const position = { latitude: 41.634812, longitude: 46.643391 };
    await createClient()("getJobs", { query: { sort: "distance" }, position });
    await createClient()("getJobs", { position: null });
    expect(sentHeaders(0)["X-Position"]).toBe("41.635,46.643");
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.test/api/v1/jobs?sort=distance");
    expect(sentHeaders(1)).not.toHaveProperty("X-Position");
  });

  it("puts values into the path safely", async () => {
    fetchMock.mockResolvedValue(answer(204));
    expect(await createClient()("deleteSession", { params: { id: "a/b" } })).toBeNull();
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.test/api/v1/me/sessions/a%2Fb");
  });
});

describe("failures", () => {
  it("rejects an answer that does not follow the contract", async () => {
    fetchMock.mockResolvedValue(answer(200, { items: [{ id: 5 }], nextCursor: null }));
    expect((await catchError(createClient()("getJobs"))).code).toBe("BAD_RESPONSE");
  });

  it("accepts an application status that is newer than the app", async () => {
    const [application] = examples.getMyApplications.items;
    fetchMock.mockResolvedValueOnce(answer(200, { items: [{ ...application, status: "ON_HOLD" }], nextCursor: null }));
    expect((await createClient()("getMyApplications")).items[0]?.status).toBe("ON_HOLD");

    const myApplication = { id: "a-1", status: "ON_HOLD", createdAt: "2026-12-24T10:00:00.000Z" };
    fetchMock.mockResolvedValueOnce(answer(200, { ...examples.getJob, myApplication }));
    expect((await createClient()("getJob", { params: { id: "x" } })).myApplication?.status).toBe("ON_HOLD");
  });

  it("reads the API's own errors, with fields and the time to wait", async () => {
    fetchMock.mockResolvedValue(answer(429, failure("RATE_LIMITED", { form: "tooManyRequests" }), { "Retry-After": "130" }));
    const error = await catchError(createClient()("requestPasswordReset", { body: { email: "a@b.az" } }));
    expect(error).toMatchObject({ code: "RATE_LIMITED", fields: { form: "tooManyRequests" }, retryAfterSeconds: 130 });
  });

  it.each<[number, ApiErrorCode]>([
    [404, "NOT_FOUND"],
    [429, "RATE_LIMITED"],
    [502, "INTERNAL"],
    [418, "BAD_RESPONSE"],
  ])("judges a page that is not JSON by its status %i", (status, code) => {
    expect(readErrorResponse(status, undefined, null).code).toBe(code);
  });

  it("reports a server that cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));
    expect((await catchError(createClient()("getConfig"))).code).toBe("NETWORK");
  });

  it("gives up after the time limit", async () => {
    fetchMock.mockImplementation(
      (_url, { signal }) => new Promise((_resolve, reject) => signal!.addEventListener("abort", () => reject(new Error("Aborted")))),
    );
    expect((await catchError(createClient(20)("getConfig"))).code).toBe("TIMEOUT");
  });

  it("does not report a request the app itself cancelled", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(async () => {
      controller.abort();
      throw new Error("Aborted");
    });
    await expect(createClient()("getConfig", { signal: controller.signal })).rejects.not.toBeInstanceOf(ApiError);
  });
});

describe("the end of a login or of an app version", () => {
  it("ends the session on 401, naming the refused token", async () => {
    token = "old-token";
    fetchMock.mockResolvedValue(answer(401, failure("UNAUTHENTICATED")));
    expect((await catchError(createClient()("getSessions"))).code).toBe("UNAUTHENTICATED");
    expect(onSessionEnded).toHaveBeenCalledWith("old-token");
  });

  it("loads public pages again as a guest", async () => {
    token = "old-token";
    fetchMock.mockResolvedValueOnce(answer(401, failure("UNAUTHENTICATED"))).mockResolvedValueOnce(answer(200, examples.getJobs));
    expect(await createClient()("getJobs")).toEqual(examples.getJobs);
    expect(sentHeaders(1)).not.toHaveProperty("Authorization");
    expect(onSessionEnded).toHaveBeenCalledTimes(1);
  });

  it("does not take a wrong password for the end of a session", async () => {
    token = "good-token";
    fetchMock.mockResolvedValue(answer(401, failure("UNAUTHENTICATED", { form: "invalidCredentials" })));
    const error = await catchError(createClient()("login", { body: { identifier: "a", password: "b" } }));
    expect(error.fields).toEqual({ form: "invalidCredentials" });
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  it("asks for an update on 426", async () => {
    fetchMock.mockResolvedValue(answer(426, failure("UPDATE_REQUIRED")));
    expect((await catchError(createClient()("getJobs"))).code).toBe("UPDATE_REQUIRED");
    expect(onUpdateRequired).toHaveBeenCalledTimes(1);
  });
});

describe("error texts", () => {
  const { az, en } = dictionaries;

  it("says how long to wait, from the server or from its known limits", () => {
    const limited = (retryAfterSeconds?: number) => new ApiError("RATE_LIMITED", { fields: { form: "tooManyRequests" }, retryAfterSeconds });
    expect(errorText(limited(130), az)).toContain("3 dəqiqə");
    expect(errorText(limited(), az)).toContain("60 dəqiqə");
    expect(errorText(limited(120 * 60), az)).toContain("120 dəqiqə");
    expect(errorText(limited(22.5 * 60 * 60), az)).toContain("23 saat");
    expect(errorText(new ApiError("RATE_LIMITED", { fields: { form: "tooManyAttempts" } }), en)).toContain("15 min");
  });

  it("shows the error code of our own mistakes, and never the raw error", () => {
    expect(errorText(new ApiError("INTERNAL", { requestId: "r-1" }), en)).toContain("r-1");
    expect(errorText(new Error("SELECT * FROM users"), en)).toBe(en.errors.INTERNAL);
  });

  it("has a text for a key this version does not know", () => {
    expect(errorText(new ApiError("CONFLICT", { fields: { form: "addedLater" as never } }), en)).toBe(en.fieldErrors.invalid);
  });
});
