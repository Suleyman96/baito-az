import { examples } from "@baito/contracts/examples";
import { screen } from "@testing-library/react-native";

import { startSession } from "@/auth/session";
import { visitorSide } from "@/auth/side";
import { az } from "@/i18n/az";
import {
  button,
  failure,
  findButton,
  findHeading,
  logIn,
  ok,
  openApp,
  options,
  press,
  requests,
  server,
  settle,
  setUpApp,
  startEmployerSession,
  type,
} from "@/test/app";

setUpApp();

const company = examples.getMyCompany;
const employer = {
  ...examples.getMe,
  role: "EMPLOYER",
  resume: null,
  workerProfile: null,
  unseenOffers: 2,
  company: { id: company.id, name: company.name, logo: null, isPrivatePerson: false },
};
const jobId = "cmjob000000satis00001";
/** Who the employer hired: a job seeker */
const worker = { id: "worker-1", name: "Aysel Kərimova", avatar: null, active: true };

beforeEach(() => {
  server["GET /me"] = () => ok(employer);
});

describe("an employer", () => {
  beforeEach(startEmployerSession);

  it("has a profile without the parts of job seekers", async () => {
    await openApp("/profile");
    expect(await screen.findByText(company.name, {}, options)).toBeOnTheScreen();
    for (const name of ["İşlərim", "İş təklifləri", "CV əlavə et"])
      expect(screen.queryByRole("button", { name })).toBeNull();
    await press("Göndərilmiş təkliflər. Yeni: 2");
    expect(screen).toHavePathname("/sent-offers");
    await press("Geri");
    await press("Seçilmişlər");
    expect(screen).toHavePathname("/saved");
    await press("Geri");
    expect(screen).toHavePathname("/profile");
    await press("Çıxış");
    expect(await findHeading("Hesabdan çıxırsan?")).toBeOnTheScreen();
  });

  it("changes the name without touching the links, which belong to the company", async () => {
    let sent: unknown;
    server["PATCH /me"] = ({ body }) => {
      sent = body;
      return ok(employer);
    };
    await openApp("/account");
    await screen.findByLabelText("Ad və soyad", {}, options);
    expect(screen.queryByLabelText("Instagram")).toBeNull();
    expect(screen.getByText(/^Elanlarda göstərilmir/)).toBeOnTheScreen();
    await type("Ad və soyad", "Leyla Quliyeva");
    await press("Yadda saxla");
    await settle();
    expect(sent).toMatchObject({ name: "Leyla Quliyeva" });
    expect(sent).not.toHaveProperty("socialLinks");
  });

  it.each([
    ["/applications", "/hiring"],
    ["/work", "/hiring"],
    ["/offers", "/sent-offers"],
    ["/offers/offer-1", "/sent-offers"],
  ])("gets their own screen instead of %s", async (from, to) => {
    await openApp(from);
    await settle();
    expect(screen).toHavePathname(to);
    if (from === "/work") expect(screen).toHaveSearchParams({ view: "workers" });
    for (const request of ["GET /me/applications", "GET /me/work", "GET /me/offers"]) {
      expect(requests.some((each) => each.startsWith(request))).toBe(false);
    }
  });

  it.each(["/alerts", "/work-profile", `/job/${jobId}/apply`])("hears that %s is for job seekers", async (address) => {
    await openApp(address);
    expect(await findHeading("Bu səhifə iş axtaranlar üçündür")).toBeOnTheScreen();
    expect(requests.some((each) => each.startsWith("GET /me/job-alerts"))).toBe(false);
    await press("İşçilərə bax");
    expect(screen).toHavePathname("/");
  });

  it("sees a job without a way to apply", async () => {
    await openApp(`/job/${jobId}`);
    expect(await findHeading("Satış məsləhətçisi")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Müraciət et" })).toBeNull();
    expect(screen.getByText("Müraciət etmək üçün iş axtaran hesabı lazımdır.")).toBeOnTheScreen();
  });

  it("searches jobs without the alerts of job seekers", async () => {
    await openApp("/search");
    expect(await screen.findByText("Satış məsləhətçisi", {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: az.alerts.cta })).toBeNull();
  });

  it("sees the map of jobs", async () => {
    await openApp("/map");
    await settle();
    expect(screen).toHavePathname("/map");
    expect(screen.queryByText("Səhifə tapılmadı")).toBeNull();
  });

  it("reads sentences that fit employers", async () => {
    server["GET /me/notifications"] = () => ok({ items: [], nextCursor: null, unreadCount: 0 });
    await openApp("/notifications");
    expect(await screen.findByText(/^Kimsə elanına müraciət edəndə/, {}, options)).toBeOnTheScreen();
  });

  it("gets from a conversation to the worker", async () => {
    server["GET /me/chats"] = () => ok({ items: [] });
    server["GET /me/chats/worker-1"] = () => ok({ ...examples.getChat, partner: worker });
    server["POST /me/chats/worker-1/read"] = () => ({ status: 204 });
    await openApp("/chats/worker-1");
    await press(/^Profilə bax: Aysel Kərimova/);
    expect(screen).toHavePathname("/worker/worker-1");
  });

  it("is told whom they can write to", async () => {
    server["GET /me/chats"] = () => ok({ items: [] });
    await openApp("/chats");
    expect(
      await screen.findByText("Müraciəti qəbul edəndən sonra işçi ilə burada yazışa bilərsən.", {}, options),
    ).toBeOnTheScreen();
  });

  it("explains a conversation that does not exist", async () => {
    server["GET /me/chats/nobody"] = () => failure(404, "NOT_FOUND");
    await openApp("/chats/nobody");
    expect(await screen.findByText("Yalnız işə qəbul etdiyin işçi ilə yazışmaq olar.", {}, options)).toBeOnTheScreen();
  });

  it("gets from a review to the worker", async () => {
    const subject = { id: "worker-1", name: worker.name, role: "SEEKER", avatar: null, company: null };
    server["GET /me/reviews"] = () =>
      ok({
        rating: { average: null, count: 0 },
        pending: [{ job: { id: "j1", title: "Ofisiant", completedAt: "2026-12-06T14:00:00.000Z" }, subject }],
        received: [],
        written: [],
      });
    await openApp("/reviews");
    expect(await findButton(`Rəy yaz: ${worker.name}, Ofisiant`)).toBeOnTheScreen();
    await press(`Profilə bax: ${worker.name}. Ofisiant`);
    expect(screen).toHavePathname("/worker/worker-1");
  });

  it("knows what goes with the account", async () => {
    await openApp("/delete-account");
    expect(
      await screen.findByText(/^Aktiv və yoxlamada olan bütün elanların bağlanacaq/, {}, options),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/CV-lərin/)).toBeNull();
  });
});

it("stops a guest who wanted to apply and logs in as an employer", async () => {
  server["POST /auth/login"] = () => ok({ ...examples.login, user: employer });
  await openApp(`/job/${jobId}`);
  await press("Müraciət et");
  await logIn();
  expect(await findHeading("Bu səhifə iş axtaranlar üçündür")).toBeOnTheScreen();
});

it.each([
  ["/hiring", "Gələn müraciətləri və işçilərini görmək üçün hesabına daxil ol."],
  ["/received/a1", "Gələn müraciətləri və işçilərini görmək üçün hesabına daxil ol."],
  ["/company-details", "Şirkət məlumatlarını dəyişmək üçün hesabına daxil ol."],
  ["/profile", "Elan ver, müraciətlərə cavab ver və işçi tap."],
])("asks a guest to log in: %s", async (address, text) => {
  visitorSide.set("EMPLOYER");
  await openApp(address);
  expect(await screen.findByText(text, {}, options)).toBeOnTheScreen();
  expect(button("Daxil ol")).toBeOnTheScreen();
});

it.each(["/hiring", "/received/a1", "/company-details"])(
  "tells a job seeker that %s is for employers",
  async (address) => {
    await startSession(examples.login);
    await openApp(address);
    expect(await findHeading("Bunun üçün işəgötürən hesabı lazımdır.")).toBeOnTheScreen();
    expect(requests.some((each) => /received|hires|company/.test(each))).toBe(false);
  },
);
