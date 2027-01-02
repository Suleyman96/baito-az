import { examples } from "@baito/contracts/examples";
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react-native";
import { Linking } from "react-native";
import * as Maps from "react-native-maps";

import { visitorSide } from "@/auth/side";
import {
  button,
  failure,
  findButton,
  findHeading,
  ok,
  openApp,
  options,
  press,
  requests,
  server,
  setNetwork,
  setUpApp,
  settle,
  startEmployerSession,
  type,
} from "@/test/app";
import {
  changeWorkerFilters,
  countWorkerFilters,
  noWorkerFilters,
  readWorkerParams,
  toWorkerParams,
  toWorkersQuery,
} from "@/workers/worker-filters";
import { formatStart } from "@/workers/format-worker";
import { startSession } from "@/auth/session";
import { dictionaries } from "@/i18n";

setUpApp();

const worker = examples.getWorkers.items[0]!;
const detail = examples.getWorker;
const workerPath = `GET /workers/${worker.id}`;
const offersPath = `/workers/${worker.id}/offers`;
const employer = { ...examples.login, user: { ...examples.login.user, id: "cmemployer00000000001", role: "EMPLOYER" as const } };
const startEmployer = () => startSession(employer);
const sent = (path: string) => requests.filter((request) => request.startsWith(`GET ${path}`));
/** Longer than the pause after typing */
async function pause() {
  for (let step = 0; step < 10; step++) await settle();
}

describe("filters for workers", () => {
  it("sends only what is set, and no amount that is wrong", () => {
    expect(toWorkersQuery(noWorkerFilters)).toEqual({});
    const filters = { ...noWorkerFilters, text: " aşpaz ", group: "food", pay: "DAY" as const, payMax: "40,5" };
    expect(toWorkersQuery(filters)).toEqual({ q: "aşpaz", professionGroup: "food", pay: "DAY", payMax: 40.5 });
    expect(toWorkersQuery({ ...filters, payMax: "çox" })).not.toHaveProperty("payMax");
    expect(toWorkersQuery({ ...filters, profession: "waiter" })).toMatchObject({ profession: "waiter" });
    expect(toWorkersQuery({ ...filters, profession: "waiter" })).not.toHaveProperty("professionGroup");
  });

  it("drops what no longer fits", () => {
    const filters = { ...noWorkerFilters, group: "food", profession: "waiter", pay: "DAY" as const, payMax: "40" };
    expect(changeWorkerFilters(filters, { group: "building" })).toMatchObject({ profession: null, payMax: "40" });
    expect(changeWorkerFilters(filters, { pay: "MONTH" })).toMatchObject({ profession: "waiter", payMax: "" });
    expect(countWorkerFilters(filters)).toBe(3);
  });

  it("survives the way to another screen, and ignores what it does not know", () => {
    const filters = {
      ...noWorkerFilters,
      text: "usta",
      districts: ["baku", "zaqatala"],
      types: ["ONE_DAY" as const],
      minExperience: 3,
      pay: "HOUR" as const,
      payMax: "5",
      availability: "weekends" as const,
      sort: "rating" as const,
    };
    expect(readWorkerParams(toWorkerParams(filters))).toEqual(filters);
    expect(readWorkerParams({ types: "NIGHT", pay: "YEAR", payMax: "5", sort: "name", minExperience: "4" })).toEqual(noWorkerFilters);
  });

  it("says when someone can start", () => {
    const strings = dictionaries.az;
    const now = Date.parse("2027-01-02T08:00:00Z");
    expect(formatStart(null, strings, now)).toBe("İndi hazırdır");
    expect(formatStart("2027-01-02", strings, now)).toBe("İndi hazırdır");
    expect(formatStart("2027-01-05", strings, now)).toMatch(/^5 yan.* tarixindən$/);
  });
});

describe("the home screen", () => {
  it("asks a visitor what they need, above the jobs, and lets them switch", async () => {
    await openApp();
    await press(/^İşçi axtarıram\./);
    expect(await findHeading("İşçi axtarırsan?")).toBeOnTheScreen();
    expect(visitorSide.get()).toBe("EMPLOYER");
    expect(await findButton(/^Əli Məmmədov, Ofisiant/)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^İşçi axtarıram\./ })).toBeNull();
    await press("İş axtarıram");
    expect(visitorSide.get()).toBe("SEEKER");
    expect(screen.queryByRole("header", { name: "İşçi axtarırsan?" })).toBeNull();
  });

  it("never asks someone with an account", async () => {
    await startSession(examples.login);
    await openApp();
    await settle();
    expect(screen.queryByRole("button", { name: /^İşçi axtarıram/ })).toBeNull();
  });

  it("shows an employer what is new without loading it", async () => {
    server["GET /me"] = () => ok({ ...examples.getMe, role: "EMPLOYER", newJobDecisions: 1, newApplications: 2, unseenOffers: 3 });
    await startEmployerSession();
    await openApp();
    expect(await findButton(/^Elanlarına bax.*1/)).toBeOnTheScreen();
    expect(button(/^Müraciətlərə bax.*2/)).toBeOnTheScreen();
    expect(button(/^Göndərilmiş təkliflər.*3/)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "İş axtarıram" })).toBeNull();
    for (const path of ["/me/jobs", "/me/received-applications", "/me/sent-offers"]) expect(sent(path)).toHaveLength(0);
  });

  it("opens the workers of a field", async () => {
    visitorSide.set("EMPLOYER");
    await openApp();
    await press("Restoran və qonaqlama");
    expect(screen).toHavePathname("/workers");
    await settle();
    const group = examples.getConfig.professionGroups[0]!.slug;
    expect(sent("/workers").at(-1)).toContain(`professionGroup=${group}`);
  });

  it("offers another try when the workers do not load", async () => {
    server["GET /workers"] = () => failure(500, "INTERNAL");
    visitorSide.set("EMPLOYER");
    await openApp();
    expect(await findButton("Yenidən yoxla")).toBeOnTheScreen();
  });
});

describe("the list of workers", () => {
  it("searches once the typing stops", async () => {
    await openApp("/workers");
    await findButton(/^Əli Məmmədov/);
    await type("İşçi axtar", "ofis");
    await type("İşçi axtar", "ofisiant");
    await pause();
    expect(sent("/workers").filter((request) => request.includes("q="))).toEqual(["GET /workers?q=ofisiant"]);
  });

  it("filters, and sends every filter", async () => {
    await openApp("/workers");
    await press("Filtrlər");
    await press("Bütün peşələr");
    await fireEvent.press(await screen.findByRole("radio", { name: "Ofisiant" }, options));
    await press("3+ il");
    await press("Həftə sonu");
    await press("Günlük");
    await type("Ən çox nə qədər ödəyərsən, ₼", "çox");
    await pause();
    expect(sent("/workers").at(-1)).not.toContain("payMax");
    await type("Ən çox nə qədər ödəyərsən, ₼", "50");
    await pause();
    const query = new URLSearchParams(sent("/workers").at(-1)!.split("?")[1]);
    expect(Object.fromEntries(query)).toEqual({ profession: "waiter", minExperience: "3", availability: "weekends", pay: "DAY", payMax: "50" });
    await press("1 işçini göstər");
    expect(await findButton(/^Filtrlər.*4/)).toBeOnTheScreen();
    await press("İşçilər xəritədə");
    expect(screen).toHavePathname("/workers/map");
    await settle();
    expect(sent("/workers/map").at(-1)).toContain("profession=waiter");
  });

  it("sorts by rating", async () => {
    await openApp("/workers");
    await press("Sırala: Reytinq");
    await settle();
    expect(sent("/workers").at(-1)).toContain("sort=rating");
  });

  it("clears the filters when nobody fits", async () => {
    server["GET /workers"] = () => ok({ items: [], nextCursor: null });
    await openApp("/workers?sort=rating&districts=baku");
    expect(await findHeading("Uyğun işçi tapılmadı")).toBeOnTheScreen();
    server["GET /workers"] = () => ok(examples.getWorkers);
    await fireEvent.press(within(screen.getByTestId("list")).getByRole("button", { name: /təmizlə/i }));
    expect(await findButton(/^Əli Məmmədov/)).toBeOnTheScreen();
    expect(sent("/workers").at(-1)).toBe("GET /workers");
  });

  it("loads the next page", async () => {
    server["GET /workers"] = () => ok({ items: [worker], nextCursor: "next" });
    await openApp("/workers");
    await findButton(/^Əli Məmmədov/);
    expect(screen.getByText("1+ işçi")).toBeOnTheScreen();
    server["GET /workers"] = () => ok({ items: [worker, { ...worker, id: "cmworker0000000000002", name: "Nigar Əliyeva" }], nextCursor: null });
    await fireEvent(screen.getByTestId("list"), "endReached");
    expect(await findButton(/^Nigar Əliyeva/)).toBeOnTheScreen();
    expect(screen.getAllByRole("button", { name: /^Əli Məmmədov/ })).toHaveLength(1);
    expect(sent("/workers").at(-1)).toBe("GET /workers?cursor=next");
  });

  it("says that there is no internet", async () => {
    setNetwork("NONE");
    await openApp("/workers");
    expect(await findHeading("İnternet yoxdur")).toBeOnTheScreen();
  });
});

describe("the map of workers", () => {
  const pin = (id: string, latitude: number) => ({
    ...examples.getWorkersMap.items[0]!,
    id,
    position: { latitude, longitude: 46.64, approximate: true },
  });

  it("shows professions, without a circle, and opens the profile", async () => {
    server[workerPath] = () => ok(detail);
    await openApp("/workers/map");
    expect(await screen.findByText("≈ Ofisiant", {}, options)).toBeOnTheScreen();
    expect(screen.queryByTestId("circle")).toBeNull();
    await press(/^Ofisiant, .*Yer təxminidir$/);
    await press(/^Profilə bax, Ofisiant/);
    expect(screen).toHavePathname(`/worker/${worker.id}`);
  });

  it("zooms into a group, and lists people of one place", async () => {
    const { animateToRegion } = Maps as unknown as { animateToRegion: jest.Mock };
    animateToRegion.mockClear();
    server["GET /workers/map"] = () => ok({ items: [pin("a", 41.2), pin("b", 41.21)], truncated: false });
    await openApp("/workers/map");
    await press("2 işçi: Ofisiant");
    expect(animateToRegion).toHaveBeenCalledTimes(1);
    await cleanup();

    server["GET /workers/map"] = () => ok({ items: [pin("a", 41.2), pin("b", 41.2)], truncated: false });
    await openApp("/workers/map");
    await press("2 işçi: Ofisiant");
    expect(await findHeading("Bu yerdə 2 işçi")).toBeOnTheScreen();
  });

  it("leads to the list with the same filters when not everyone fits", async () => {
    server["GET /workers/map"] = () => ok({ items: [pin("a", 41.2)], truncated: true });
    await openApp("/workers/map?profession=waiter");
    await press(/^Xəritədə 1 işçi göstərilir/);
    expect(screen).toHavePathname("/workers");
    await settle();
    expect(sent("/workers?").at(-1)).toContain("profession=waiter");
  });

  it("says when nobody fits, and when it failed", async () => {
    server["GET /workers/map"] = () => ok({ items: [], truncated: false });
    await openApp("/workers/map");
    expect(await screen.findByText("Uyğun işçi tapılmadı", {}, options)).toBeOnTheScreen();
    await cleanup();
    await openApp("/workers/map?districts=baku");
    await press(/^Uyğun işçi tapılmadı\. /);
    await settle();
    expect(sent("/workers/map").at(-1)).toBe("GET /workers/map");
    await cleanup();
    server["GET /workers/map"] = () => failure(500, "INTERNAL");
    await openApp("/workers/map");
    expect(await findButton("Yenidən yoxla")).toBeOnTheScreen();
  });
});

describe("a worker's profile", () => {
  beforeEach(() => {
    server[workerPath] = () => ok(detail);
    server[`GET ${offersPath}`] = () => ok({ ...examples.getWorkerOffers, offers: [] });
  });
  const open = () => openApp(`/worker/${worker.id}`);

  it("shows a visitor everything, and asks them to log in for an offer", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await open();
    expect(await findHeading("Əli Məmmədov")).toBeOnTheScreen();
    expect(screen.getByText(detail.profile!.bio!)).toBeOnTheScreen();
    expect(screen.getByText(detail.reviews[0]!.comment)).toBeOnTheScreen();
    await press(/^Instagram/);
    expect(openURL).toHaveBeenCalledWith(detail.socialLinks[0]!.url);
    expect(sent("/workers/").filter((request) => request.includes("offers"))).toHaveLength(0);
    await press("İş təklif et");
    expect(screen).toHavePathname("/login");
  });

  it("opens the photos in full size", async () => {
    const photos = [1, 2].map((number) => ({ id: `cmimage000000000000${number}`, url: `https://example.com/${number}.jpg` }));
    server[workerPath] = () => ok({ ...detail, profile: { ...detail.profile!, portfolio: photos } });
    await open();
    await press("İşindən şəkil 2");
    expect(await screen.findByText("2 / 2", {}, options)).toBeOnTheScreen();
    await press("Əvvəlki şəkil");
    expect(screen.getByText("1 / 2")).toBeOnTheScreen();
    await press("Bağla");
    expect(screen.queryByText("1 / 2")).toBeNull();
  });

  it("says that only the newest reviews are shown", async () => {
    server[workerPath] = () => ok({ ...detail, rating: { average: 4.5, count: 30 } });
    await open();
    expect(await screen.findByText(/^Ən yeni \d+ rəy göstərilir/, {}, options)).toBeOnTheScreen();
  });

  it("offers nothing to a hidden profile", async () => {
    server[workerPath] = () => ok({ ...detail, profile: null, socialLinks: [] });
    await startEmployer();
    await open();
    expect(await screen.findByText("Bu şəxsin iş profili gizlidir.", {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "İş təklif et" })).toBeNull();
  });

  it("lets an employer write only to someone they agreed with", async () => {
    await startEmployer();
    await open();
    await findButton("İş təklif et");
    await settle();
    expect(screen.queryByRole("button", { name: /^Mesaj yaz/ })).toBeNull();
    await cleanup();
    const [chat] = examples.getChats.items;
    server["GET /me/chats"] = () => ok({ items: [{ ...chat!, partner: { ...chat!.partner, id: worker.id, active: true } }] });
    await startEmployer();
    await open();
    await press("Mesaj yaz: Əli Məmmədov");
    expect(screen).toHavePathname(`/chats/${worker.id}`);
  });

  it("shows an employer what they sent, with a status it does not know", async () => {
    const [offer] = examples.getWorkerOffers.offers;
    server[`GET ${offersPath}`] = () => ok({ ...examples.getWorkerOffers, offers: [{ ...offer!, status: "POSTPONED" }] });
    await startEmployer();
    await open();
    expect(await findHeading("Göndərdiyin təkliflər")).toBeOnTheScreen();
    expect(screen.getByText("Statusu saytda yoxla")).toBeOnTheScreen();
  });

  it("tells the owner that employers do not see them", async () => {
    server["GET /me"] = () => ok({ ...examples.getMe, workerProfile: { ...examples.getMe.workerProfile!, visible: false } });
    await startSession(examples.login);
    await open();
    expect(await screen.findByText(/^Profilin gizlidir/, {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "İş təklif et" })).toBeNull();
  });

  it("says when the person is gone", async () => {
    server[workerPath] = () => failure(404, "NOT_FOUND");
    await open();
    expect(await findHeading("Profil tapılmadı")).toBeOnTheScreen();
  });
});

describe("offering work", () => {
  const message = "Salam! Şənbə günü restoranda kömək lazımdır.";
  const job = { id: "cmjob0000000000000009", title: "Aşpaz köməkçisi", waiting: false };
  const offers = { ...examples.getWorkerOffers, jobs: [...examples.getWorkerOffers.jobs, job] };
  beforeEach(async () => {
    server[workerPath] = () => ok(detail);
    server[`GET ${offersPath}`] = () => ok(offers);
    await startEmployer();
  });
  const open = () => openApp(`/worker/${worker.id}/offer`);

  it("sends the message with the chosen job, and confirms it", async () => {
    let body: unknown;
    server[`POST ${offersPath}`] = (request) => {
      body = request.body;
      return { status: 201, body: examples.sendOffer };
    };
    await open();
    await press(/^Elan \(istəyə bağlı\)/);
    expect(await screen.findByRole("radio", { name: /cavab gözləyir/ }, options)).toBeDisabled();
    await fireEvent.press(screen.getByRole("radio", { name: job.title }));
    await type("Mesaj", message);
    await press("Təklifi göndər");
    expect(await findHeading("Təklifin göndərildi")).toBeOnTheScreen();
    expect(body).toEqual({ message, jobId: job.id });
    // The list marks answers as seen, so only looking at it may load it
    expect(sent("/me/sent-offers")).toHaveLength(0);
    await press("Göndərilmiş təkliflər");
    expect(screen).toHavePathname("/sent-offers");
  });

  it("checks the message before sending", async () => {
    await open();
    await findButton("Təklifi göndər");
    await type("Mesaj", "Salam");
    await press("Təklifi göndər");
    expect(await screen.findByText("Mesaj ən azı 10 simvol olmalıdır.", {}, options)).toBeOnTheScreen();
    expect(requests.some((request) => request.startsWith("POST"))).toBe(false);
  });

  it("needs a job when an offer without one already waits", async () => {
    server[`GET ${offersPath}`] = () => ok({ ...offers, generalWaiting: true });
    await open();
    await findButton("Təklifi göndər");
    await type("Mesaj", message);
    await press("Təklifi göndər");
    expect(await screen.findByText("Təklifin hansı elan haqqında olduğunu seç.", {}, options)).toBeOnTheScreen();
    expect(requests.some((request) => request.startsWith("POST"))).toBe(false);
  });

  it.each([
    [409, "CONFLICT", { form: "alreadySent" }, /artıq göndərilib/],
    [404, "NOT_FOUND", { form: "notAvailable" }, /hazırda təklif qəbul etmir/],
    [429, "RATE_LIMITED", { form: "tooMany" }, /Sabah yenidən cəhd et/],
    [422, "VALIDATION", { jobId: "jobInvalid" }, /artıq aktiv deyil/],
  ])("explains a refusal and keeps the message: %s", async (status, code, fields, text) => {
    server[`POST ${offersPath}`] = () => failure(status, code, fields as unknown as Record<string, string>);
    await open();
    await findButton("Təklifi göndər");
    await type("Mesaj", message);
    await press("Təklifi göndər");
    expect(await screen.findByText(text, {}, options)).toBeOnTheScreen();
    await settle();
    expect(screen.getByLabelText("Mesaj")).toHaveProp("value", message);
  });

  it("asks before a written message is left", async () => {
    await open();
    await findButton("Təklifi göndər");
    await type("Mesaj", message);
    await press("Geri");
    expect(await findHeading(dictionaries.az.form.leaveTitle)).toBeOnTheScreen();
  });

  it("shows no form when nothing can be sent", async () => {
    server[`GET ${offersPath}`] = () => ok({ ...offers, available: false });
    await open();
    expect(await findHeading("Bu işçi hazırda təklif qəbul etmir")).toBeOnTheScreen();
    await cleanup();
    server[`GET ${offersPath}`] = () => ok({ ...examples.getWorkerOffers, generalWaiting: true });
    await startEmployer();
    await open();
    expect(await findHeading("Təklifin cavab gözləyir")).toBeOnTheScreen();
  });

  it("is only for employers", async () => {
    await startSession(examples.login);
    await open();
    expect(await findHeading("Bu bölmə işəgötürənlər üçündür")).toBeOnTheScreen();
  });
});

describe("sent offers", () => {
  const [waiting, answered] = examples.getSentOffers.items as [
    (typeof examples.getSentOffers.items)[number],
    (typeof examples.getSentOffers.items)[number],
  ];

  it("keeps the new mark although the server says it only once", async () => {
    await startEmployer();
    await openApp("/sent-offers");
    expect(await screen.findByText("Yeni", {}, options)).toBeOnTheScreen();
    expect(screen.getByText(answered.reply!)).toBeOnTheScreen();
    server["GET /me/sent-offers"] = () => ok({ items: [waiting, { ...answered, isNew: false }], nextCursor: null });
    const before = sent("/me/sent-offers").length;
    await act(async () => screen.getByTestId("list").props.refreshControl.props.onRefresh());
    await settle();
    expect(sent("/me/sent-offers").length).toBeGreaterThan(before);
    expect(screen.getByText("Yeni")).toBeOnTheScreen();
  });

  it("asks once when it opens", async () => {
    await startEmployer();
    await openApp("/sent-offers");
    await screen.findByText("Yeni", {}, options);
    await settle();
    expect(sent("/me/sent-offers")).toHaveLength(1);
  });

  it("cancels an agreement after asking", async () => {
    server[`POST /me/sent-offers/${answered.id}/cancel`] = () => ok({ ...answered, status: "CANCELLED", canCancel: false, isNew: false });
    await startEmployer();
    await openApp("/sent-offers");
    await press(/^Razılaşmanı ləğv et/);
    expect(await screen.findByText(/^İşçiyə xəbər gedəcək/, {}, options)).toBeOnTheScreen();
    expect(requests.some((request) => request.startsWith("POST"))).toBe(false);
    await press("Bəli, ləğv et");
    expect(await screen.findByText("Ləğv edildi", {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Razılaşmanı ləğv et/ })).toBeNull();
  });

  it("explains why it is too late to cancel", async () => {
    server[`POST /me/sent-offers/${answered.id}/cancel`] = () => failure(409, "CONFLICT", { form: "offerClosed" });
    await startEmployer();
    await openApp("/sent-offers");
    await press(/^Razılaşmanı ləğv et/);
    await press("Bəli, ləğv et");
    expect(await screen.findByText(/^Bu razılaşmanı artıq ləğv etmək olmaz/, {}, options)).toBeOnTheScreen();
  });

  it("shows unknown statuses, people who are gone, and an empty list", async () => {
    server["GET /me/sent-offers"] = () =>
      ok({ items: [{ ...waiting, status: "POSTPONED", worker: { ...waiting.worker, hasPage: false } }], nextCursor: null });
    await startEmployer();
    await openApp("/sent-offers");
    expect(await screen.findByText("Statusu saytda yoxla", {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Profilə bax/ })).toBeNull();
    await cleanup();
    server["GET /me/sent-offers"] = () => ok({ items: [], nextCursor: null });
    await startEmployer();
    await openApp("/sent-offers");
    await press("İşçilərə bax");
    expect(screen).toHavePathname("/workers");
  });
});
