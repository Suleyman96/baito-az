import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { isSignedByMeta, readMessages, readWhatsAppSettings, sameSecret, sendWhatsAppText, whatsAppLink } from "../whatsapp";

const env = {
  WHATSAPP_NUMBER: "+1 555 000 0000",
  WHATSAPP_PHONE_NUMBER_ID: "111",
  WHATSAPP_TOKEN: "token",
  WHATSAPP_APP_SECRET: "secret",
  WHATSAPP_VERIFY_TOKEN: "sixteen-characters",
};
const settings = readWhatsAppSettings(env)!;

describe("readWhatsAppSettings", () => {
  it("keeps only the digits of the number", () => expect(settings.number).toBe("15550000000"));
  it.each(Object.keys(env))("is off without %s", (name) => expect(readWhatsAppSettings({ ...env, [name]: " " })).toBeNull());
  it("is off with a verify token that is easy to guess", () => expect(readWhatsAppSettings({ ...env, WHATSAPP_VERIFY_TOKEN: "short" })).toBeNull());
});

it("makes a link with the message ready", () => {
  expect(whatsAppLink("15550000000", "Kod & şifrə?")).toBe("https://wa.me/15550000000?text=Kod%20%26%20%C5%9Fifr%C9%99%3F");
});

it("compares secrets of any length", () => {
  expect(sameSecret("abc", "abc")).toBe(true);
  expect(sameSecret("abc", "abcd")).toBe(false);
  expect(sameSecret("", "abc")).toBe(false);
});

describe("isSignedByMeta", () => {
  const sign = (body: string, secret: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  it("accepts only the signature of this very body with our secret", () => {
    expect(isSignedByMeta("{}", sign("{}", "secret"), "secret")).toBe(true);
    expect(isSignedByMeta("{ }", sign("{}", "secret"), "secret")).toBe(false);
    expect(isSignedByMeta("{}", sign("{}", "other"), "secret")).toBe(false);
    expect(isSignedByMeta("{}", null, "secret")).toBe(false);
  });
});

describe("readMessages", () => {
  const message = { id: "wamid.1", from: "994501234567", timestamp: "1798000000", type: "text", text: { body: "Salam" } };
  const report = (value: unknown) => ({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value }] }] });
  const metadata = { phone_number_id: "111" };

  it("reads a text message", () => {
    expect(readMessages(report({ metadata, messages: [message] }), "111")).toEqual([{ id: "wamid.1", from: "994501234567", text: "Salam", sentAt: new Date(1798000000000) }]);
  });
  it.each<[string, unknown]>([
    ["a sender whose number is hidden", { metadata, messages: [{ ...message, from: undefined, from_user_id: "AZ.1" }] }],
    ["a picture", { metadata, messages: [{ ...message, type: "image", text: undefined }] }],
    ["a report about our own message", { metadata, statuses: [{ id: "wamid.2", status: "delivered" }] }],
    ["a message to another number", { metadata: { phone_number_id: "222" }, messages: [message] }],
    ["no metadata", { messages: [message] }],
  ])("leaves out %s", (_name, value) => expect(readMessages(report(value), "111")).toEqual([]));
  it.each([null, "x", [], {}, { entry: "x" }, { entry: [null, { changes: [null, {}] }] }])("survives %j", (value) => expect(readMessages(value, "111")).toEqual([]));
});

describe("sendWhatsAppText", () => {
  it("sends the text to Meta", async () => {
    const doFetch = vi.fn(async () => Response.json({}));
    await sendWhatsAppText(settings, "994501234567", "Kod", doFetch);
    const [url, init] = doFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v25.0/111/messages");
    expect(init.headers).toMatchObject({ Authorization: "Bearer token" });
    expect(JSON.parse(String(init.body))).toEqual({ messaging_product: "whatsapp", to: "994501234567", type: "text", text: { body: "Kod", preview_url: false } });
  });
  it("names only the error's number when Meta refuses", async () => {
    const doFetch = async () => Response.json({ error: { code: 131047, message: "to 994501234567" } }, { status: 400 });
    await expect(sendWhatsAppText(settings, "994501234567", "Kod", doFetch)).rejects.toThrow(/^WhatsApp 400, error 131047$/);
  });
});
