import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import {
  applyBodySchema, chatMessageBodySchema, codeResetBodySchema, buildPath, buildQuery, deleteMeBodySchema, errorResponseSchema, formatPosition, jobsMapQuerySchema, jobsQuerySchema,
  loginBodySchema, notificationSchema, offerReplyBodySchema, positionHeaderSchema, pushTokenBodySchema, readNotificationsBodySchema,
  registerBodySchema, reviewBodySchema, toFieldErrors, updateMeBodySchema, uploadBodySchema, workerProfileBodySchema, workersQuerySchema,
} from "../src";
import { examples } from "../src/examples";

const errorsOf = (schema: ZodType, input: unknown) => {
  const parsed = schema.safeParse(input);
  return parsed.success ? null : toFieldErrors(parsed.error);
};
/** A query string as the server receives it */
const received = (query: string) => Object.fromEntries(query.replace(/^\?/, "").split("&").filter(Boolean).map((part) => part.split("=").map(decodeURIComponent)));

describe("job filters", () => {
  it("take several districts, categories and types", () => {
    expect(jobsQuerySchema.parse({ districts: "zaqatala,qax,zaqatala", categories: "sales", types: "ONE_DAY,PART_TIME" })).toMatchObject({
      districts: ["zaqatala", "qax"],
      categories: ["sales"],
      types: ["ONE_DAY", "PART_TIME"],
      sort: "recent",
      limit: 20,
    });
  });
  it("treat empty values as not given", () => expect(jobsQuerySchema.parse({ q: " ", districts: "", locationId: "", payMin: "" })).toEqual({ sort: "recent", limit: 20 }));
  it("read pay as the website does: monthly by default, reversed ranges put right", () => {
    expect(jobsQuerySchema.parse({ payMin: "900", payMax: "3,50" })).toMatchObject({ payMin: 3.5, payMax: 900, pay: "MONTH" });
    expect(jobsQuerySchema.parse({ payMin: "3", pay: "HOUR" })).toMatchObject({ payMin: 3, pay: "HOUR" });
  });
  it("survive the way through buildQuery", () => {
    const query = { q: "satıcı & kassir", types: ["ONE_DAY" as const], districts: ["zaqatala", "qax"], pay: "HOUR" as const, payMin: 3.5, radiusKm: 10, sort: "distance" as const, limit: 10, cursor: "a+b=" };
    expect(jobsQuerySchema.parse(received(buildQuery(query)))).toEqual(query);
  });
  it("report what is wrong", () => {
    expect(errorsOf(jobsQuerySchema, { types: "NIGHT", limit: "500", payMin: "abc", radiusKm: "0" })).toEqual({ types: "invalid", limit: "invalid", payMin: "payInvalid", radiusKm: "invalid" });
  });
});

describe("map rectangle", () => {
  const bounds = { north: "41.7", south: "41.5", east: "46.8", west: "46.5" };
  it("reads numbers and the same filters", () => expect(jobsMapQuerySchema.parse({ ...bounds, types: "ONE_DAY" })).toEqual({ north: 41.7, south: 41.5, east: 46.8, west: 46.5, types: ["ONE_DAY"] }));
  it("refuses missing, impossible and swapped sides", () => {
    expect(errorsOf(jobsMapQuerySchema, { ...bounds, north: undefined, east: "" })).toEqual({ north: "boundsInvalid", east: "boundsInvalid" });
    expect(errorsOf(jobsMapQuerySchema, { ...bounds, north: "91" })).toEqual({ north: "boundsInvalid" });
    expect(errorsOf(jobsMapQuerySchema, { ...bounds, north: "41.1" })).toEqual({ south: "boundsInvalid" });
  });
});

describe("worker filters", () => {
  it("read an amount without a period as monthly", () => expect(workersQuerySchema.parse({ payMax: "700", districts: "qax,sheki" })).toMatchObject({ pay: "MONTH", payMax: 700, districts: ["qax", "sheki"] }));
});

describe("position", () => {
  it("is rounded to about 100 m on both sides", () => {
    expect(formatPosition({ latitude: 41.634567, longitude: 46.643211 })).toBe("41.635,46.643");
    expect(positionHeaderSchema.parse("41.634567,46.643211")).toEqual({ latitude: 41.635, longitude: 46.643 });
  });
  it.each(["", "41.6", "95,46", "41.6,200", "a,b"])("refuses %j", (value) => expect(positionHeaderSchema.safeParse(value).success).toBe(false));
});

describe("buildPath", () => {
  it("fills and encodes path values", () => {
    expect(buildPath("getJob", { id: "a/b" })).toBe("/api/v1/jobs/a%2Fb");
    expect(buildPath("getJobs", {}, { types: ["ONE_DAY"], limit: 10 })).toBe("/api/v1/jobs?types=ONE_DAY&limit=10");
  });
});

describe("register and login", () => {
  const body = { name: "Əli  Məmmədov", phone: "050 111 00 01", password: "secret123", acceptTerms: true as const };
  it("cleans the input", () =>
    expect(registerBodySchema.parse(body)).toEqual({ role: "SEEKER", name: "Əli Məmmədov", email: null, phone: "+994501110001",
      whatsappPhone: null, password: "secret123", companyName: null, acceptTerms: true, deviceName: null }));
  it("lowercases the email", () => expect(registerBodySchema.parse({ ...body, email: " Ali@Mail.AZ " }).email).toBe("ali@mail.az"));
  it("keeps the company for employers only", () => {
    expect(registerBodySchema.parse({ ...body, role: "EMPLOYER", companyName: "Bərəkət  Market" }).companyName).toBe("Bərəkət Market");
    expect(registerBodySchema.parse({ ...body, companyName: "Bərəkət Market" }).companyName).toBe(null);
  });
  it("uses the website's error keys", () => {
    expect(errorsOf(registerBodySchema, {})).toEqual({ name: "nameRequired", password: "passwordShort", acceptTerms: "termsRequired" });
    expect(errorsOf(registerBodySchema, { ...body, name: "Əli1", phone: "123", email: "x" })).toEqual({ name: "nameInvalid", phone: "phoneInvalid", email: "emailInvalid" });
    expect(errorsOf(registerBodySchema, { ...body, phone: "" })).toEqual({ email: "contactRequired" });
    expect(errorsOf(loginBodySchema, {})).toEqual({ identifier: "invalidCredentials", password: "invalidCredentials" });
  });
});

describe("account", () => {
  it("changes only what is sent", () => {
    expect(updateMeBodySchema.parse({ email: "" })).toEqual({ email: null, locale: "az" });
    expect(updateMeBodySchema.parse({ socialLinks: { instagram: "@ali", tiktok: null } })).toEqual({ socialLinks: { instagram: "@ali", tiktok: null }, locale: "az" });
    expect(errorsOf(updateMeBodySchema, { email: null, phone: null })).toEqual({ email: "contactRequired" });
  });
  it("takes the current password for new contacts. Whether it is needed is up to the server", () => {
    expect(updateMeBodySchema.parse({ email: "Yeni@example.az", currentPassword: " parol 1 ", locale: "ja" })).toEqual({ email: "yeni@example.az", currentPassword: " parol 1 ", locale: "ja" });
    expect(updateMeBodySchema.parse({ phone: "" })).toEqual({ phone: null, locale: "az" });
    expect(errorsOf(updateMeBodySchema, { currentPassword: 1 })).toEqual({ currentPassword: "invalid" });
  });
  it("needs a tick and the password to delete", () => expect(errorsOf(deleteMeBodySchema, {})).toEqual({ confirm: "confirmRequired", password: "currentPasswordWrong" }));
});

describe("worker profile", () => {
  const body = { name: "Əli Məmmədov", phone: "0501110001", primaryProfession: "waiter", district: "zaqatala", workTypes: ["PART_TIME" as const], visible: true };
  it("fills in what is left out", () => {
    expect(workerProfileBodySchema.parse({ ...body, additionalProfessions: ["waiter", "cook", "cook"] })).toMatchObject({
      phone: "+994501110001", additionalProfessions: ["cook"], bio: null, availableFrom: null, availableDays: [], expectedPay: { amount: null, period: "MONTH" }, workplace: "ONSITE",
    });
  });
  it("uses the website's error keys", () => {
    expect(errorsOf(workerProfileBodySchema, { visible: true, name: "" })).toEqual({
      name: "nameRequired", phone: "phoneRequired", primaryProfession: "professionRequired", district: "districtRequired", workTypes: "workTypeRequired",
    });
    expect(errorsOf(workerProfileBodySchema, { ...body, phone: "", bio: "x".repeat(501), experienceYears: 99, availableFrom: "2027-02-31", expectedPay: { amount: 3.555, period: "HOUR" } })).toEqual({
      phone: "phoneRequired", bio: "textTooLong", experienceYears: "numberInvalid", availableFrom: "dateInvalid", expectedPay: "payInvalid",
    });
    expect(errorsOf(workerProfileBodySchema, { ...body, skills: Array.from({ length: 16 }, (_, i) => `skill_${i}`) })).toEqual({ skills: "tooManySkills" });
    expect(errorsOf(workerProfileBodySchema, { ...body, availableFrom: "2099-01-01" })).toEqual({ availableFrom: "dateInvalid" });
    expect(errorsOf(workerProfileBodySchema, { ...body, additionalProfessions: ["a", "b", "c", "d", "e", "f"], portfolioImageIds: ["1", "2", "3"], portfolioUploadIds: ["4", "5", "6"] })).toEqual({
      additionalProfessions: "tooManyProfessions", portfolioUploadIds: "imagesTooMany",
    });
  });
});

describe("other bodies", () => {
  it("application: the message is optional", () => {
    expect(applyBodySchema.parse({})).toEqual({ message: null });
    expect(errorsOf(applyBodySchema, { message: "x".repeat(1001) })).toEqual({ message: "messageLong" });
  });
  it("offer reply", () => {
    expect(offerReplyBodySchema.parse({ decision: "ACCEPTED", reply: " Bəli " })).toEqual({ decision: "ACCEPTED", reply: "Bəli" });
    expect(errorsOf(offerReplyBodySchema, { reply: "x".repeat(1001) })).toEqual({ decision: "decisionRequired", reply: "replyLong" });
  });
  it("review", () => {
    expect(errorsOf(reviewBodySchema, { jobId: "j", subjectId: "u", rating: 6, comment: "ok" })).toEqual({ rating: "ratingInvalid", comment: "commentShort" });
    expect(errorsOf(reviewBodySchema, { jobId: "j", subjectId: "u" })).toEqual({ rating: "ratingInvalid", comment: "commentShort" });
  });
  it("upload: type and size depend on the purpose", () => {
    const file = { purpose: "RESUME" as const, fileName: "cv.pdf", mimeType: "application/pdf", size: 4_000_000 };
    expect(errorsOf(uploadBodySchema, file)).toBe(null);
    expect(errorsOf(uploadBodySchema, { ...file, purpose: "AVATAR" })).toEqual({ mimeType: "imageType", size: "imageTooLarge" });
    expect(errorsOf(uploadBodySchema, { ...file, size: 6_000_000 })).toEqual({ size: "resumeTooLarge" });
  });
  it("notifications: some or all, never neither", () => {
    expect(readNotificationsBodySchema.safeParse({ ids: ["a"] }).success).toBe(true);
    expect(readNotificationsBodySchema.safeParse({ all: true }).success).toBe(true);
    expect(errorsOf(readNotificationsBodySchema, {})).toEqual({ form: "invalid" });
  });
  it("push token", () => {
    expect(pushTokenBodySchema.safeParse({ token: "ExponentPushToken[abc-123]", platform: "IOS", locale: "az" }).success).toBe(true);
    expect(errorsOf(pushTokenBodySchema, { token: "abc", platform: "IOS", locale: "az" })).toEqual({ token: "invalid" });
  });
});

describe("an app older than the server", () => {
  it("still reads new fields, notification types, codes and keys", () => {
    const [notification] = examples.getNotifications.items;
    expect(notificationSchema.parse({ ...notification, type: "JOB_REMINDER", extra: 1 })).toEqual({ ...notification, type: "UNKNOWN" });
    expect(errorResponseSchema.parse({ error: { code: "PAYMENT", fields: { name: "nameRude" }, requestId: "r" } })).toEqual({ error: { code: "INTERNAL", fields: { name: "invalid" }, requestId: "r" } });
  });
});

describe("codes and messages", () => {
  const body = { phone: "050 111 00 01", code: " 123-456 ", newPassword: "secret123" };
  it("take a code as people paste it, and a WhatsApp number of any country", () => {
    expect(codeResetBodySchema.parse(body)).toEqual({ phone: "+994501110001", code: "123456", newPassword: "secret123" });
    expect(codeResetBodySchema.parse({ ...body, phone: "+90 532 123 45 67" }).phone).toBe("+905321234567");
    expect(errorsOf(codeResetBodySchema, { ...body, phone: "", code: "12345" })).toEqual({ phone: "whatsappInvalid", code: "codeInvalid" });
  });
  it("need a text and a key", () => {
    expect(chatMessageBodySchema.parse({ text: " Salam ", clientKey: "abcd-1234" })).toEqual({ text: "Salam", clientKey: "abcd-1234" });
    expect(errorsOf(chatMessageBodySchema, { text: " ", clientKey: "abcd-1234" })).toEqual({ text: "messageRequired" });
  });
});
