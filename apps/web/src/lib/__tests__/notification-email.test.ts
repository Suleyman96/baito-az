import { describe, expect, it, vi } from "vitest";
import { locales } from "@/i18n/config";
import { buildAnswerEmail, buildApplicationEmail, buildArchiveEmail, buildMessageEmail, buildOfferEmail, buildReviewEmail, buildWithdrawalEmail, deliver, type Mailer } from "../notification-email";

const email = buildApplicationEmail({
  to: "employer@example.az",
  applicantName: "Əli Məmmədov",
  jobTitle: "Ofisiant",
  appliedAt: new Date("2026-10-12T08:30:00Z"),
  link: "https://baito.work/az/my/applications/abc",
});

describe("buildApplicationEmail", () => {
  it("names the applicant, the job and the date, and links to the application", () => {
    expect(email.subject).toBe("Yeni müraciət: Ofisiant");
    expect(email.text).toContain("Əli Məmmədov");
    expect(email.text).toContain("12:30"); // Baku time
    expect(email.text).toContain("https://baito.work/az/my/applications/abc");
  });
});

describe("deliver", () => {
  const working: Mailer = { configured: true, send: vi.fn(async () => {}) };

  it("sends once and records it", async () => {
    expect(await deliver("PENDING", email, working)).toMatchObject({ emailStatus: "SENT" });
    expect(working.send).toHaveBeenCalledWith(email);
  });

  it("never sends an already-sent notification again (retried submit)", async () => {
    const mailer: Mailer = { configured: true, send: vi.fn(async () => {}) };
    expect(await deliver("SENT", email, mailer)).toBeNull();
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it("records a failure instead of throwing", async () => {
    const failing: Mailer = { configured: true, send: async () => { throw new Error("SMTP timeout"); } };
    await expect(deliver("PENDING", email, failing)).resolves.toEqual({ emailStatus: "FAILED", emailError: "SMTP timeout" });
  });

  it("does not try without an email service or an address, and retries failed ones", async () => {
    const off: Mailer = { configured: false, send: vi.fn(async () => {}) };
    expect(await deliver("PENDING", email, off)).toEqual({ emailStatus: "NOT_CONFIGURED" });
    expect(off.send).not.toHaveBeenCalled();
    expect(await deliver("PENDING", null, working)).toEqual({ emailStatus: "NO_ADDRESS" });
    expect(await deliver("FAILED", email, working)).toMatchObject({ emailStatus: "SENT" });
  });
});

describe("buildArchiveEmail", () => {
  const archive = buildArchiveEmail({
    to: "employer@example.az",
    jobTitle: "Kassir",
    jobType: "Yarım ştat",
    archivedAt: new Date("2026-11-03T20:00:00Z"),
    link: "https://baito.work/az/my/jobs",
    idempotencyKey: "job-archive/n1",
  });

  it("names the job, its type, the Baku date and how to reactivate it", () => {
    expect(archive.subject).toBe("Elan arxivə keçirildi: Kassir");
    expect(archive.text).toContain("Elan: Kassir");
    expect(archive.text).toContain("Növ: Yarım ştat");
    expect(archive.text).toContain("4 noyabr 2026"); // 20:00Z is already 4 November in Baku
    expect(archive.text).toContain("yenidən aktivləşdirə");
    expect(archive.text).toContain("https://baito.work/az/my/jobs");
    expect(archive.idempotencyKey).toBe("job-archive/n1");
  });
});

describe("buildWithdrawalEmail", () => {
  const build = (lang: (typeof locales)[number]) =>
    buildWithdrawalEmail({ to: "employer@example.az", applicantName: "Əli Məmmədov", jobTitle: "Ofisiant", withdrawnAt: new Date("2026-10-12T08:30:00Z"), link: "https://baito.work/az/my/applications/abc", lang });

  it.each(locales)("names the job, the applicant and the Baku time, and links to the application (%s)", (lang) => {
    const { subject, text } = build(lang);
    expect(subject).toContain("Ofisiant");
    for (const part of ["Ofisiant", "Əli Məmmədov", "12:30", "https://baito.work/az/my/applications/abc"]) expect(text).toContain(part);
    expect(subject + text).not.toMatch(/[{}]/);
  });

  it("has its own texts in every language", () => expect(new Set(locales.map((lang) => build(lang).subject)).size).toBe(locales.length));
});

describe("buildAnswerEmail", () => {
  const build = (lang: (typeof locales)[number]) =>
    buildAnswerEmail({ to: "seeker@example.az", jobTitle: "Ofisiant", link: "https://baito.work/az/my/applications", lang, idempotencyKey: "application-answer/n1" });

  it("says that there is an answer, but not which", () => {
    const { subject, text, idempotencyKey } = build("az");
    expect(subject).toBe("«Ofisiant» elanına müraciətinizə cavab var");
    expect(text).toContain("https://baito.work/az/my/applications");
    expect(text).not.toMatch(/qəbul|rədd/i);
    expect(idempotencyKey).toBe("application-answer/n1");
  });

  it("has its own texts in every language", () => {
    const emails = locales.map(build);
    expect(new Set(emails.map(({ subject }) => subject)).size).toBe(locales.length);
    for (const { subject, text } of emails) {
      expect(subject).toContain("Ofisiant");
      expect(subject + text).not.toMatch(/[{}]/);
    }
  });
});

describe("buildOfferEmail", () => {
  const build = (kind: "offer" | "reply", jobTitle: string | null, lang: (typeof locales)[number] = "az") =>
    buildOfferEmail({ to: "someone@example.az", kind, jobTitle, link: "https://baito.work/az/my/offers", lang, idempotencyKey: `job-${kind}/n1` });

  it("tells an offer from an answer, and not what the answer is", () => {
    expect(build("offer", "Ofisiant").subject).toBe("Sizə iş təklifi gəldi: Ofisiant");
    expect(build("reply", "Ofisiant").subject).toBe("İş təklifinizə cavab var: Ofisiant");
    expect(build("reply", "Ofisiant").text).not.toMatch(/qəbul|rədd/i);
    expect(build("reply", null).idempotencyKey).toBe("job-reply/n1");
  });

  it("has its own texts in every language, with and without a job", () => {
    for (const kind of ["offer", "reply"] as const) {
      for (const jobTitle of ["Ofisiant", null]) {
        const emails = locales.map((lang) => build(kind, jobTitle, lang));
        expect(new Set(emails.map(({ subject }) => subject)).size).toBe(locales.length);
        for (const { subject, text } of emails) {
          expect(text).toContain("https://baito.work/az/my/offers");
          expect(subject.includes("Ofisiant") && text.includes("Ofisiant")).toBe(jobTitle !== null);
          expect(subject + text).not.toMatch(/[{}]|null/);
        }
      }
    }
  });
});

it("buildMessageEmail has its own texts in every language and links to the conversation", () => {
  const emails = locales.map((lang) => buildMessageEmail({ to: "someone@example.az", link: "https://baito.work/az/my/messages/u1", lang, idempotencyKey: "message/c1:u2/3" }));
  expect(new Set(emails.map(({ subject }) => subject)).size).toBe(locales.length);
  for (const { text, idempotencyKey } of emails) {
    expect(text).toContain("https://baito.work/az/my/messages/u1");
    expect(idempotencyKey).toBe("message/c1:u2/3");
  }
});

describe("buildReviewEmail", () => {
  const build = (approved: boolean, reason: string | null = null, lang: (typeof locales)[number] = "az") =>
    buildReviewEmail({ to: "employer@example.az", jobTitle: "Kassir", approved, reason, link: "https://baito.work/az/my/jobs", lang, idempotencyKey: "job-review/n1" });

  it("tells an approved job from a rejected one, and gives the reason when there is one", () => {
    expect(build(true).subject).toBe("Elanınız təsdiqləndi: Kassir");
    expect(build(true).text).not.toContain("Səbəb");
    expect(build(false).subject).toBe("Elanınız təsdiqlənmədi: Kassir");
    expect(build(false).text).not.toContain("Səbəb");
    expect(build(false, "Maaş yazılmayıb").text).toContain("Səbəb: Maaş yazılmayıb");
  });

  it("has its own texts in every language", () => {
    for (const approved of [true, false]) {
      const emails = locales.map((lang) => build(approved, "Why", lang));
      expect(new Set(emails.map(({ subject }) => subject)).size).toBe(locales.length);
      for (const { subject, text } of emails) {
        expect(text).toContain("https://baito.work/az/my/jobs");
        expect(subject + text).not.toMatch(/[{}]/);
      }
    }
  });
});
