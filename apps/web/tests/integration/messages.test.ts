import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/messages/[partnerId]/route";
import { db } from "@/lib/db";
import { MESSAGE_MAX } from "@/lib/messages";
import { softDeleteUser } from "@/server/services/account-deletion";
import { countUnreadChats, getChat, listChats, markChatRead, sendMessage } from "@/server/services/messages";
import { LIMITS } from "@/server/services/rate-limit";
import { handleReport, listReports, reportChat } from "@/server/services/reports";
import { createAdmin, createApplication, createEmployer, createJob, createSeeker } from "./data";
import { actAs } from "./request";

type Person = { id: string; role: "SEEKER" | "EMPLOYER" | "ADMIN" };
const write = (from: Person, to: Person, text = "Salam", clientKey: string = randomUUID()) => sendMessage(from, to.id, { text, clientKey });
const closed = { ok: false, error: "closed" };

async function pair(status: "NEW" | "REVIEWED" | "ACCEPTED" | "REJECTED" | "WITHDRAWN" = "ACCEPTED") {
  const [employer, seeker] = await Promise.all([createEmployer(), createSeeker()]);
  const job = await createJob(employer);
  const application = await createApplication(job, seeker, { status });
  return { employer, seeker, job, application };
}
const texts = async (viewer: Person, partner: Person) => {
  const chat = await getChat(viewer, partner.id);
  return chat.ok ? chat.data.messages.map(({ text, mine }) => `${mine ? "me" : "them"}: ${text}`) : chat.code;
};

beforeEach(async () => void (await db.rateLimit.deleteMany()));

describe("who can write", () => {
  it.each(["NEW", "REVIEWED", "REJECTED", "WITHDRAWN"] as const)("nobody while the application is %s", async (status) => {
    const { employer, seeker } = await pair(status);
    expect(await write(employer, seeker)).toEqual(closed);
    expect(await write(seeker, employer)).toEqual(closed);
    expect(await texts(employer, seeker)).toBe("NOT_FOUND");
    expect(await texts(seeker, employer)).toBe("NOT_FOUND");
    expect(await listChats(employer)).toEqual([]);
  });

  it("both, once the application is accepted", async () => {
    const { employer, seeker, job } = await pair();
    expect(await texts(seeker, employer)).toEqual([]);
    expect(await listChats(seeker)).toMatchObject([{ partner: { id: employer.id }, jobTitle: job.title, last: null, unread: 0 }]);
    expect(await write(seeker, employer, "  Saat neçədə?\u202e ")).toMatchObject({ ok: true, seq: 1 });
    expect(await write(employer, seeker, "Doqquzda")).toMatchObject({ ok: true, seq: 2 });
    expect(await texts(employer, seeker)).toEqual(["them: Saat neçədə?", "me: Doqquzda"]);
    expect(await texts(seeker, employer)).toEqual(["me: Saat neçədə?", "them: Doqquzda"]);
  });

  it("both, once an offer is accepted, with or without a job", async () => {
    const [employer, seeker] = await Promise.all([createEmployer(), createSeeker()]);
    const offer = await db.jobOffer.create({ data: { employerId: employer.id, workerId: seeker.id, message: "Gəlin", status: "PENDING" } });
    expect(await write(seeker, employer)).toEqual(closed);
    await db.jobOffer.update({ where: { id: offer.id }, data: { status: "ACCEPTED", respondedAt: new Date() } });
    expect(await write(seeker, employer)).toMatchObject({ ok: true });
    expect(await listChats(employer)).toMatchObject([{ partner: { id: seeker.id }, jobTitle: null, unread: 1 }]);
  });

  it("both, still after the answer changed or the job is gone", async () => {
    const { employer, seeker, job, application } = await pair();
    await write(employer, seeker);
    await db.application.update({ where: { id: application.id }, data: { status: "REJECTED" } });
    expect(await write(seeker, employer)).toMatchObject({ ok: true });
    await db.job.delete({ where: { id: job.id } });
    expect(await write(employer, seeker)).toMatchObject({ ok: true });
    expect(await texts(seeker, employer)).toHaveLength(3);
  });

  it("no one else: not strangers, not admins, not two people of one side", async () => {
    const { employer, seeker } = await pair();
    await write(employer, seeker, "Gizli");
    const [other, otherEmployer, admin] = await Promise.all([createSeeker(), createEmployer(), createAdmin()]);
    for (const stranger of [other, otherEmployer, admin]) {
      for (const partner of [employer, seeker]) {
        expect(await texts(stranger, partner)).toBe("NOT_FOUND");
        expect(await write(stranger, partner)).toEqual(closed);
        expect(await reportChat(stranger, partner.id, { reason: "SPAM", details: null })).toMatchObject({ code: "NOT_FOUND" });
      }
      expect(await listChats(stranger)).toEqual([]);
      expect(await countUnreadChats(stranger)).toBe(0);
    }
  });

  it("not to or from someone blocked, who can still be read", async () => {
    const { employer, seeker } = await pair();
    await write(seeker, employer, "Salam");
    await db.user.update({ where: { id: seeker.id }, data: { blockedAt: new Date() } });
    expect(await write(employer, seeker)).toEqual(closed);
    expect(await write(seeker, employer)).toEqual(closed);
    expect(await getChat(employer, seeker.id)).toMatchObject({ data: { canSend: false, messages: [{ text: "Salam" }] } });
  });
});

describe("sending", () => {
  it("saves a message that is sent twice once, also at the same moment", async () => {
    const { employer, seeker } = await pair();
    const key = randomUUID();
    const answers = await Promise.all([write(seeker, employer, "Bir", key), write(seeker, employer, "Bir", key), write(seeker, employer, "Bir", key)]);
    expect(answers).toMatchObject([1, 1, 1].map((seq) => ({ ok: true, seq })));
    expect(answers.filter((answer) => answer.ok && !answer.again)).toHaveLength(1);
    // The same key of the other person is another message
    expect(await write(employer, seeker, "İki", key)).toMatchObject({ ok: true, seq: 2 });
    expect(await write(seeker, employer, "Bir", key)).toMatchObject({ ok: true, seq: 1 });
    expect(await getChat(seeker, employer.id)).toMatchObject({ data: { lastSeq: 2, messages: [{ text: "Bir" }, { text: "İki" }] } });
  });

  it("numbers messages of both without gaps when they write at once", async () => {
    const { employer, seeker } = await pair();
    const answers = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? write(employer, seeker, `e${i}`) : write(seeker, employer, `s${i}`))));
    expect(answers.map((answer) => answer.ok && answer.seq).sort((a, b) => Number(a) - Number(b))).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it("refuses an empty and a too long message", async () => {
    const { employer, seeker } = await pair();
    expect(await write(seeker, employer, " \n\u0000 ")).toEqual({ ok: false, error: "empty" });
    expect(await write(seeker, employer, "a".repeat(MESSAGE_MAX + 1))).toEqual({ ok: false, error: "tooLong" });
    expect(await write(seeker, employer, "a".repeat(MESSAGE_MAX))).toMatchObject({ ok: true });
    expect(await write(seeker, employer, "a", "x' OR 1")).toEqual({ ok: false, error: "failed" });
  });

  it("stops only a program", async () => {
    const { employer, seeker } = await pair();
    for (let i = 0; i < LIMITS.messageMinute.max; i++) expect(await write(seeker, employer, `${i}`)).toMatchObject({ ok: true });
    expect(await write(seeker, employer)).toEqual({ ok: false, error: "tooManyRequests" });
    expect(await write(employer, seeker)).toMatchObject({ ok: true });
  });
});

describe("reading", () => {
  it("counts conversations with something new, and only for the one who did not write it", async () => {
    const { employer, seeker } = await pair();
    await write(seeker, employer);
    await write(seeker, employer);
    expect([await countUnreadChats(employer), await countUnreadChats(seeker)]).toEqual([1, 0]);
    expect(await listChats(employer)).toMatchObject([{ unread: 2 }]);
    // Opening it marks nothing; what was shown does
    await getChat(employer, seeker.id);
    expect(await countUnreadChats(employer)).toBe(1);
    expect(await markChatRead(employer, seeker.id, 1)).toEqual({ changed: true });
    expect(await listChats(employer)).toMatchObject([{ unread: 1 }]);
    expect(await markChatRead(employer, seeker.id, 99)).toEqual({ changed: false });
    expect(await markChatRead(employer, seeker.id, 2)).toEqual({ changed: true });
    expect(await markChatRead(employer, seeker.id, 1)).toEqual({ changed: false });
    expect(await countUnreadChats(employer)).toBe(0);
  });

  it("keeps a message unread that came while the answer was written", async () => {
    const { employer, seeker } = await pair();
    await write(seeker, employer);
    await write(employer, seeker);
    expect(await countUnreadChats(employer)).toBe(1);
  });

  it("gives pages of older messages, and new ones after a number", async () => {
    const { employer, seeker } = await pair();
    await write(seeker, employer, "1");
    const { id } = await db.conversation.findFirstOrThrow({ where: { employerId: employer.id } });
    await db.message.createMany({ data: Array.from({ length: 119 }, (_, i) => ({ conversationId: id, seq: i + 2, fromEmployer: false, text: `${i + 2}`, clientKey: randomUUID() })) });
    await db.conversation.update({ where: { id }, data: { lastSeq: 120 } });
    const seqs = async (query: { after?: number; before?: number }) => {
      const chat = await getChat(employer, seeker.id, query);
      const all = chat.ok ? chat.data.messages.map(({ seq }) => seq) : [];
      return [all.length, all[0], all.at(-1)];
    };
    expect(await seqs({})).toEqual([50, 71, 120]);
    expect(await seqs({ before: 71 })).toEqual([50, 21, 70]);
    expect(await seqs({ before: 21 })).toEqual([20, 1, 20]);
    expect(await seqs({ after: 30 })).toEqual([50, 31, 80]);
    expect(await seqs({ after: 120 })).toEqual([0, undefined, undefined]);
  });

  it("answers an open page, and no one else", async () => {
    const { employer, seeker } = await pair();
    await write(seeker, employer, "Salam");
    const ask = async (query = "?after=0&lang=az") => {
      const response = await GET(new Request(`http://localhost/api/messages/${seeker.id}${query}`), { params: Promise.resolve({ partnerId: seeker.id }) });
      return { status: response.status, body: await response.json(), cache: response.headers.get("Cache-Control") };
    };
    await actAs(null);
    expect((await ask()).status).toBe(401);
    await actAs(await createEmployer());
    expect((await ask()).status).toBe(404);
    await actAs(employer);
    expect((await ask("?after=-1")).status).toBe(400);
    expect(await ask()).toMatchObject({ status: 200, cache: "private, no-store", body: { userId: employer.id, canSend: true, full: false, messages: [{ seq: 1, mine: false, text: "Salam", day: "Bu gün", clientKey: null }] } });
    expect(await countUnreadChats(employer)).toBe(1);
  });
});

describe("a deleted account", () => {
  it("takes its own texts along and leaves the other person theirs", async () => {
    const { employer, seeker } = await pair();
    await write(seeker, employer, "Nömrəm belədir");
    await write(employer, seeker, "Oldu");
    await softDeleteUser(seeker.id);
    expect(await texts(employer, seeker)).toEqual(["them: null", "me: Oldu"]);
    expect(await write(employer, seeker)).toEqual(closed);
    await softDeleteUser(employer.id);
    expect(await db.conversation.count({ where: { employerId: employer.id } })).toBe(0);
  });

  it("leaves no text behind that was sent in the same moment", async () => {
    const { employer, seeker } = await pair();
    await write(seeker, employer);
    await Promise.all([...Array.from({ length: 8 }, () => write(seeker, employer, "Son söz")), softDeleteUser(seeker.id)]);
    expect(await db.message.count({ where: { conversation: { seekerId: seeker.id }, fromEmployer: false, text: { not: null } } })).toBe(0);
  });
});

describe("a report", () => {
  it("gives the admins a copy of what the reported person wrote, and comes back when it is sent again", async () => {
    const { employer, seeker } = await pair();
    const admin = await createAdmin();
    await write(seeker, employer, "Mənim sözüm");
    expect(await reportChat(seeker, employer.id, { reason: "SCAM", details: null })).toMatchObject({ code: "NOT_FOUND" });
    await write(employer, seeker, "Əvvəlcə pul göndər");
    expect(await reportChat(seeker, employer.id, { reason: "SCAM", details: "Pul istəyir" })).toMatchObject({ ok: true });
    const mine = async (handled: boolean) => {
      const result = await listReports(admin, handled);
      return result.ok ? result.data.reports.filter(({ reporter }) => reporter?.id === seeker.id) : [];
    };
    const [report] = await mine(false);
    expect(report).toMatchObject({ targetType: "USER", reason: "SCAM", text: "Əvvəlcə pul göndər", responsible: { id: employer.id } });
    await handleReport(admin, report.id, "DISMISSED");
    await write(employer, seeker, "Tez ol");
    await reportChat(seeker, employer.id, { reason: "OFFENSIVE", details: null });
    expect(await mine(false)).toMatchObject([{ id: report.id, reason: "OFFENSIVE", text: "Əvvəlcə pul göndər\n\nTez ol", handledAt: null }]);
  });
});
