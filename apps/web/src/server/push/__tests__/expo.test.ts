import { describe, expect, it, vi } from "vitest";
import { createExpoSender } from "../expo";

const message = { to: "ExponentPushToken[secret-1]", title: "Yeni müraciət", body: "Salam", data: { type: "NEW_APPLICATION" }, threadId: "n1" };
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const callOf = (fetch: ReturnType<typeof reply>) => fetch.mock.calls[0] as unknown as [string, RequestInit];

describe("createExpoSender", () => {
  it("is off without an access token and then never contacts Expo", async () => {
    const fetch = reply(200, { data: [] });
    for (const accessToken of [undefined, "", "  "]) {
      const sender = createExpoSender({ accessToken, fetch });
      expect(sender.configured).toBe(false);
      await expect(sender.send([message])).rejects.toThrow("EXPO_ACCESS_TOKEN is not set");
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends the messages with the access token and returns a result for each", async () => {
    const fetch = reply(200, { data: [{ status: "ok", id: "ticket-1" }, { status: "error", message: "\"ExponentPushToken[x]\" is gone", details: { error: "DeviceNotRegistered" } }, { status: "error" }] });
    const sender = createExpoSender({ accessToken: "expo_test", fetch });
    expect(sender.configured).toBe(true);
    expect(await sender.send([message, message, message])).toEqual([{ id: "ticket-1" }, { error: "DeviceNotRegistered" }, { error: "Unknown" }]);

    const [url, init] = callOf(fetch);
    expect(url).toBe("https://exp.host/--/api/v2/push/send");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer expo_test");
    expect(JSON.parse(String(init.body))[0]).toEqual({ ...message, sound: "default", priority: "high", ttl: 86400 });
  });

  it("asks for receipts by id", async () => {
    const fetch = reply(200, { data: { a: { status: "ok" }, b: { status: "error", details: { error: "InvalidCredentials" } } } });
    const receipts = await createExpoSender({ accessToken: "expo_test", fetch }).receipts(["a", "b", "c"]);
    expect([...receipts]).toEqual([["a", { error: null }], ["b", { error: "InvalidCredentials" }]]);
    expect(callOf(fetch)[0]).toBe("https://exp.host/--/api/v2/push/getReceipts");
    expect(JSON.parse(String(callOf(fetch)[1].body))).toEqual({ ids: ["a", "b", "c"] });
  });

  it("fails without repeating Expo's text, which can contain tokens", async () => {
    const send = (fetch: typeof globalThis.fetch) => createExpoSender({ accessToken: "expo_test", fetch }).send([message]).then(() => "sent", (e: Error) => e.message);
    expect(await send(reply(401, { errors: [{ code: "UNAUTHORIZED", message: "secret-1" }] }))).toBe("Expo send 401: UNAUTHORIZED");
    expect(await send(vi.fn(async () => new Response("<html>", { status: 502 })))).toBe("Expo send 502: no data");
    expect(await send(reply(200, { data: [] }))).toBe("Expo send: unexpected answer");
  });
});
