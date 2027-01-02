import { examples } from "@baito/contracts/examples";
import { act, screen, within } from "@testing-library/react-native";

import { startSession } from "@/auth/session";
import { dictionaries } from "@/i18n";
import { addDays, today } from "@/jobs/calendar";
import { formatDate } from "@/jobs/format-job";
import { failure, findButton, findHeading, ok, openApp, options, press, requests, server, setNetwork, settle, setUpApp, startEmployerSession, type } from "@/test/app";

setUpApp();

const [wedding, waiter] = examples.getOwnJobs.items as [(typeof examples.getOwnJobs.items)[number], (typeof examples.getOwnJobs.items)[number]];
const nothing = { edit: false, close: false, reopen: false, reactivate: false, complete: false, review: false };
const listJobs = (...items: object[]) => {
  server["GET /me/jobs"] = () => ok({ items, nextCursor: null });
};
const count = (request: string) => requests.filter((sent) => sent === request).length;
const findText = (text: string | RegExp) => screen.findByText(text, {}, options);

beforeEach(() => startEmployerSession());

it("shows every job with its status, pay, place, dates and applications", async () => {
  listJobs(
    wedding,
    { ...waiter, newDecision: true, lastDay: "2027-01-23" },
    { ...waiter, id: "rejected-1", title: "Bağban", status: "REJECTED", lastDay: null, rejectReason: "Ünvan yoxdur", can: { ...nothing, edit: true } },
    { ...waiter, id: "archived-1", title: "Kassir", status: "ARCHIVED", lastDay: null, archivedOn: "2026-12-20", can: { ...nothing, reactivate: true } },
  );
  await openApp("/my-jobs");
  expect(await findHeading("Toy üçün ofisiant")).toBeOnTheScreen();
  expect(screen.getByText("Yoxlanılır")).toBeOnTheScreen();
  expect(screen.getByText("27 dekabr, bazar, 14:00–22:00")).toBeOnTheScreen();
  expect(screen.getByText("Müraciət yoxdur")).toBeOnTheScreen();
  expect(screen.getByText("Dərc olunub")).toBeOnTheScreen();
  expect(screen.getByText("Yeni qərar")).toBeOnTheScreen();
  expect(screen.getByText("23 yan tarixinədək aktivdir")).toBeOnTheScreen();
  expect(screen.getByText("Səbəb: Ünvan yoxdur")).toBeOnTheScreen();
  expect(screen.getByText(/^Arxivə keçirilib: 20 dek\./)).toBeOnTheScreen();
  // Only what the server allows, and the public page only while it is listed
  expect(screen.queryByRole("button", { name: "Bağla: Toy üçün ofisiant" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Elana bax: Toy üçün ofisiant" })).toBeNull();
  expect(screen.getByRole("button", { name: "Elana bax: Ofisiant" })).toBeOnTheScreen();
});

it("opens the applications of a job", async () => {
  await openApp("/my-jobs");
  await press("Müraciətlər: 2 · Yeni: 1: Ofisiant");
  await settle();
  expect(screen).toHavePathname("/hiring");
  expect(screen).toHaveSearchParams({ jobId: waiter.id });
});

it("keeps the mark of a new decision while the list is open", async () => {
  let asked = 0;
  server["GET /me/jobs"] = () => ok({ items: [{ ...waiter, newDecision: asked++ === 0 }], nextCursor: null });
  server[`POST /me/jobs/${waiter.id}/close`] = () => failure(409, "CONFLICT", { form: "jobChanged" });
  await openApp("/my-jobs");
  await findText("Yeni qərar");
  await press("Bağla: Ofisiant");
  await press("Bəli, bağla");
  await findText(/^Elanın vəziyyəti dəyişib/);
  await settle();
  expect(asked).toBeGreaterThan(1);
  expect(screen.getByText("Yeni qərar")).toBeOnTheScreen();
});

it("closes a job after saying who is still waiting", async () => {
  let job: object = waiter;
  server["GET /me/jobs"] = () => ok({ items: [job], nextCursor: null });
  server[`POST /me/jobs/${waiter.id}/close`] = () => ok((job = examples.closeJob));
  await openApp("/my-jobs");
  await press("Bağla: Ofisiant");
  expect(await findText(/Cavab gözləyən namizədlər: 1\. Onlara/)).toBeOnTheScreen();
  expect(count(`POST /me/jobs/${waiter.id}/close`)).toBe(0);
  await press("Bəli, bağla");
  expect(await findText("Elan bağlandı.")).toBeOnTheScreen();
  expect(await findText("Bağlanıb")).toBeOnTheScreen();
  expect(screen.getByText(/^Yenidən açılan elan/)).toBeOnTheScreen();
});

it("completes a job only after a warning, and keeps the question open when that fails", async () => {
  listJobs(waiter);
  server[`POST /me/jobs/${waiter.id}/complete`] = () => failure(500, "INTERNAL");
  await openApp("/my-jobs");
  await press("Tamamlandı kimi işarələ: Ofisiant");
  expect(await findText(/Bunu geri qaytarmaq olmur\.[^]*əvvəlcə qəbul et/)).toBeOnTheScreen();
  await press("Bəli, iş tamamlandı");
  expect(await findText(/test-request/)).toBeOnTheScreen();
  server[`POST /me/jobs/${waiter.id}/complete`] = () => ok(examples.completeJob);
  listJobs(examples.completeJob);
  await press("Bəli, iş tamamlandı");
  expect(await findText("İş tamamlandı.")).toBeOnTheScreen();
  await press("Rəy yaz: Ofisiant");
  await settle();
  expect(screen).toHavePathname("/reviews");
});

it("puts a monthly job back at once", async () => {
  let sent: unknown;
  listJobs({ ...waiter, status: "ARCHIVED", lastDay: null, archivedOn: "2026-12-20", can: { ...nothing, reactivate: true } });
  server[`POST /me/jobs/${waiter.id}/reactivate`] = ({ body }) => {
    sent = body;
    listJobs(examples.reactivateJob);
    return ok(examples.reactivateJob);
  };
  await openApp("/my-jobs");
  await press("Yenidən aktivləşdir: Ofisiant");
  expect(await findText("Elan yenidən saytdadır.")).toBeOnTheScreen();
  expect(sent).toEqual({});
});

it("asks for a new date before a one-day job goes back", async () => {
  let sent: unknown;
  listJobs({ ...wedding, status: "ARCHIVED", archivedOn: "2026-12-27", can: { ...nothing, reactivate: true } });
  server[`POST /me/jobs/${wedding.id}/reactivate`] = ({ body }) => {
    sent = body;
    return ok({ ...wedding, status: "ACTIVE", can: { ...nothing, edit: true } });
  };
  await openApp("/my-jobs");
  await press("Yenidən aktivləşdir: Toy üçün ofisiant");
  await press("Aktivləşdir");
  expect(await findText("Tarix və saatı seç.")).toBeOnTheScreen();
  expect(sent).toBeUndefined();
  const day = addDays(today(), 1);
  if (day.slice(0, 7) !== today().slice(0, 7)) await press("Növbəti ay");
  await press(formatDate(day, dictionaries.az as never).long);
  await type("Başlama saatı", "930");
  await press("Aktivləşdir");
  expect(await findText("Elan yenidən saytdadır.")).toBeOnTheScreen();
  expect(sent).toEqual({ workDate: day, startTime: "09:30" });
});

it("shows a status that it does not know, and says what to do once the work has started", async () => {
  listJobs({ ...waiter, status: "PAUSED", can: nothing }, { ...wedding, status: "CLOSED", workStart: "2026-12-01T10:00:00.000Z", can: { ...nothing, edit: true } });
  await openApp("/my-jobs");
  expect(await findText("Statusu saytda yoxla")).toBeOnTheScreen();
  expect(screen.getByText(/^İşin başlama vaxtı keçib/)).toBeOnTheScreen();
});

it("invites to write the first job", async () => {
  listJobs();
  await openApp("/my-jobs");
  expect(await findHeading("Hələ elanın yoxdur")).toBeOnTheScreen();
  await press("Yeni elan");
  await settle();
  expect(screen).toHavePathname("/my-job/new");
});

it("says when the jobs cannot be loaded, and tries again", async () => {
  server["GET /me/jobs"] = () => failure(400, "VALIDATION");
  await openApp("/my-jobs");
  const retry = await findButton("Yenidən yoxla");
  expect(retry).toBeOnTheScreen();
  listJobs(waiter);
  await press("Yenidən yoxla");
  expect(await findHeading("Ofisiant")).toBeOnTheScreen();
});

it("says that there is no internet", async () => {
  setNetwork("NONE");
  await openApp("/my-jobs");
  await act(async () => undefined);
  expect(await findButton("Yenidən yoxla")).toBeOnTheScreen();
  expect(within(screen.root!).queryByText("Ofisiant")).toBeNull();
});

it("tells a job seeker that an employer account is needed", async () => {
  await startSession(examples.login);
  await openApp("/my-job/new");
  expect(await findHeading("İşəgötürən hesabı lazımdır")).toBeOnTheScreen();
  expect(requests).not.toContain("GET /me/company");
});
