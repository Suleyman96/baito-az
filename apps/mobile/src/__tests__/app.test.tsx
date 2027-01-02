import { examples, jobContactExamples } from "@baito/contracts/examples";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { onlineManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen } from "@testing-library/react-native";
import { getDocumentAsync } from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import { launchImageLibraryAsync, type ImagePickerAsset } from "expo-image-picker";
import * as Localization from "expo-localization";
import * as Location from "expo-location";
import Constants from "expo-constants";
import * as Network from "expo-network";
import * as Notifications from "expo-notifications";
import { renderRouter } from "expo-router/testing-library";
import { Alert, Linking, Share } from "react-native";
import * as Maps from "react-native-maps";

import { resetUpdateRequired } from "@/api/update-required";
import { clearSession, restartSession, startSession } from "@/auth/session";
import { chosenLanguage } from "@/i18n";
import { savedArea } from "@/jobs/area";
import { savedConfig } from "@/jobs/queries";
import { recentSearches } from "@/jobs/recent-searches";
import { forgetPosition, getUserPosition } from "@/location/position";
import { leavePush, pushPermission } from "@/push/push";
import { getSampleJob, getSamplePage } from "@/test/sample-jobs";

type Answer = { status: number; body?: unknown };
type Server = Record<string, (request: { body: unknown; headers: Record<string, string> }) => Answer>;

const ok = (body: unknown): Answer => ({ status: 200, body });
const failure = (status: number, code: string, fields?: Record<string, string>): Answer => ({
  status,
  body: { error: { code, fields, requestId: "test-request" } },
});
const listFields = ["types", "categories", "districts"];

/** What a test changes about the server's answers, by "METHOD /path" */
let server: Server;
const requests: string[] = [];
/** The X-Position header of every request that had one, by "METHOD /path" */
const positions: Record<string, string> = {};
let offline = false;

function answerJobs(url: URL): Answer {
  const id = /^\/api\/v1\/jobs\/([^/]+)$/.exec(url.pathname)?.[1];
  if (id) {
    const job = getSampleJob(id);
    return job ? ok(job) : failure(404, "NOT_FOUND");
  }
  const query = Object.fromEntries(
    [...url.searchParams].map(([name, value]) => [name, listFields.includes(name) ? value.split(",") : /^\d+$/.test(value) ? Number(value) : value]),
  );
  return ok(getSamplePage(query));
}

async function answer(address: string, init: RequestInit): Promise<Answer> {
  const url = new URL(address, "http://localhost");
  const request = `${init.method} ${url.pathname.replace("/api/v1", "")}`;
  requests.push(request + url.search);
  const headers = init.headers as Record<string, string>;
  if (headers["X-Position"]) positions[request] = headers["X-Position"];
  const prepared = server[request];
  if (prepared) {
    return prepared({ body: init.body ? JSON.parse(init.body as string) : null, headers });
  }
  if (request === "GET /config") return ok(examples.getConfig);
  if (request === "GET /jobs/map") return ok(examples.getJobsMap);
  if (request === "GET /me") return ok(examples.getMe);
  if (request === "GET /me/saved-jobs") return ok(examples.getSavedJobs);
  if (request === "GET /districts/zaqatala/locations") return ok(examples.getLocations);
  if (request === "GET /me/applications") return ok(examples.getMyApplications);
  if (request === "GET /me/notifications") return ok(examples.getNotifications);
  if (request === "GET /me/offers") return ok(examples.getOffers);
  if (request === "GET /me/work") return ok(examples.getWork);
  if (request === "GET /me/chats") return ok(examples.getChats);
  if (request === "GET /me/job-alerts") return ok(examples.getJobAlerts);
  if (request === "GET /companies") return ok(examples.getCompanies);
  if (request === "GET /me/reviews") return ok(examples.getMyReviews);
  if (request === "GET /me/sessions") return ok(examples.getSessions);
  if (request === "POST /auth/logout") return { status: 204 };
  if (request === "GET /jobs" || request.startsWith("GET /jobs/")) return answerJobs(url);
  throw new Error(`Unexpected request: ${request}`);
}

const setPhoneLanguage = (languageCode: string) =>
  jest.mocked(Localization.getLocales).mockReturnValue([{ languageCode } as Localization.Locale]);
function setNetwork(type: "NONE" | "WIFI") {
  offline = type === "NONE";
  jest.mocked(Network.getNetworkStateAsync).mockResolvedValue({ type } as Network.NetworkState);
}

/** What the phone says about its position, and what the user answers when it asks */
function setLocation(state: "ask" | "refused" | "granted", answer: "refused" | "granted" = "refused") {
  const permission = (value: string) => ({ granted: value === "granted", canAskAgain: value === "ask" }) as Location.LocationPermissionResponse;
  const place = { coords: { latitude: 41.634812, longitude: 46.643391 } } as Location.LocationObject;
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission(state));
  jest.mocked(Location.requestForegroundPermissionsAsync).mockReset().mockResolvedValue(permission(answer));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(place);
}

async function openApp(initialUrl = "/") {
  await renderRouter("./src/app", { initialUrl });
  // Saved data is read before the first screen
  await act(async () => undefined);
}

const options = { timeout: 5000 };
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const findButton = (name: string | RegExp) => screen.findByRole("button", { name }, options);
const heading = (name: string) => screen.getByRole("header", { name });
const findHeading = (name: string) => screen.findByRole("header", { name }, options);
const press = async (name: string | RegExp) => fireEvent.press(await findButton(name));
/** Lets answers that are on their way arrive. The time is not real: expo-router's test helper sees to that */
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(50)));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

async function logIn() {
  await type("Email və ya telefon", "ali@example.com");
  await type("Şifrə", "wrong-or-right-1");
  await press("Daxil ol");
}

jest.setTimeout(20_000);

beforeEach(async () => {
  server = {};
  requests.length = 0;
  for (const request of Object.keys(positions)) delete positions[request];
  setLocation("ask");
  forgetPosition();
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (offline) throw new TypeError("Network request failed");
    const { status, body } = await answer(url, init);
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  }) as typeof fetch;
  setPhoneLanguage("az");
  setNetwork("WIFI");
  onlineManager.setOnline(true);
  resetUpdateRequired();
  await clearSession();
  await AsyncStorage.clear();
  await AsyncStorage.setItem("baito.installed", "1");
  savedConfig.set(null);
  savedArea.set(null);
  chosenLanguage.set(null);
  recentSearches.set([]);
  restartSession();
});

afterEach(cleanup);

describe("without an account", () => {
  it.each([
    ["Seçilmiş", "/saved", "Əvvəlcə daxil ol"],
    ["Müraciət", "/applications", "Əvvəlcə daxil ol"],
    ["Profil", "/profile", "Hesabına daxil ol"],
  ])("opens the %s tab", async (tab, path, title) => {
    await openApp();
    await press(tab);
    expect(screen).toHavePathname(path);
    expect(heading(title)).toBeOnTheScreen();
  });

  it("opens a job from the home screen and goes back", async () => {
    await openApp();
    await press(/^Satış məsləhətçisi, Satış, Bərəkət Market/);
    expect(screen).toHavePathname("/job/cmjob000000satis00001");
    expect(await findHeading("Satış məsləhətçisi")).toBeOnTheScreen();
    await press("Geri");
    expect(screen).toHavePathname("/");
  });

  it.each([
    ["a phone", jobContactExamples.PHONE, "Zəng et: +994500000001", "tel:+994500000001"],
    ["WhatsApp", jobContactExamples.WHATSAPP, "WhatsApp-da yaz: +994500000001", "https://wa.me/994500000001"],
  ])("reaches the employer by %s", async (_name, contact, label, address) => {
    const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    server["GET /jobs/cmjob000000satis00001"] = () => ok({ ...examples.getJob, contact });
    await openApp("/job/cmjob000000satis00001");
    await press(label);
    expect(openUrl).toHaveBeenLastCalledWith(address);
  });

  it.each([
    ["applications only", jobContactExamples.SITE_ONLY],
    ["a way that this version does not know", { method: "PIGEON", phone: "+994500000001" }],
  ])("shows no number for %s, and still lets the user apply", async (_name, contact) => {
    server["GET /jobs/cmjob000000satis00001"] = () => ok({ ...examples.getJob, contact, myApplication: null });
    await openApp("/job/cmjob000000satis00001");
    expect(await findButton("Müraciət et")).toBeOnTheScreen();
    expect(screen.queryByText(/994|Zəng et|WhatsApp/)).toBeNull();
  });

  it("shows a one-day job on the home screen however far ahead it is", async () => {
    const [sample] = getSamplePage({ types: ["ONE_DAY"] }).items;
    const workStart = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
    server["GET /jobs"] = () => ok({ items: [{ ...sample, title: "Peyin çıxarmağa fəhlə", workStart }], nextCursor: null });
    await openApp();
    await findHeading("Bir günlük işlər");
    // Among the one-day jobs and among the new ones
    expect(await screen.findAllByRole("button", { name: /Peyin çıxarmağa fəhlə/ }, options)).toHaveLength(2);
    // Both lists are asked for, the new jobs of every kind
    expect(requests.filter((request) => request.startsWith("GET /jobs?") && !request.includes("types="))).not.toHaveLength(0);
  });

  it("explains a job that does not exist, with back leading home", async () => {
    await openApp("/job/unknown");
    expect(await findHeading("Bu elan tapılmadı")).toBeOnTheScreen();
    await press("Geri");
    expect(screen).toHavePathname("/");
  });

  it.each([
    ["en", "What are you looking for?"],
    ["ja", "どんな仕事を探す？"],
    ["ru", "Что ищешь?"],
  ])("follows the phone's language: %s", async (language, title) => {
    setPhoneLanguage(language);
    await openApp();
    expect(heading(title)).toBeOnTheScreen();
  });

  it("changes the language in the profile, keeps it, and can follow the phone again", async () => {
    setPhoneLanguage("en");
    await openApp("/profile");
    await press("Language: English");
    await fireEvent.press(screen.getByRole("radio", { name: "Azərbaycanca" }));
    expect(heading("Hesabına daxil ol")).toBeOnTheScreen();
    expect(await AsyncStorage.getItem("baito.language")).toBe('"az"');

    await cleanup();
    chosenLanguage.set(null);
    await AsyncStorage.setItem("baito.language", '"ru"');
    await openApp("/profile");
    await press("Язык: Русский");
    await fireEvent.press(screen.getByRole("radio", { name: "Язык телефона (English)" }));
    expect(screen.getByLabelText("Language: English")).toBeOnTheScreen();
  });
});

describe("search", () => {
  it("finds jobs by text, and offers the search again later", async () => {
    await openApp("/search");
    await screen.findByText("20+ elan", {}, options);
    await type("İş axtar", "fındıq");
    expect(await screen.findByText("11 elan", {}, options)).toBeOnTheScreen();
    await fireEvent(screen.getByLabelText("İş axtar"), "submitEditing");

    await press("Axtarışı təmizlə");
    await fireEvent(screen.getByLabelText("İş axtar"), "focus");
    await press("fındıq");
    expect(screen.getByLabelText("İş axtar")).toHaveDisplayValue("fındıq");
    expect(await AsyncStorage.getItem("baito.recentSearches")).toContain("fındıq");
  });

  it("filters in the sheet and counts the filters", async () => {
    await openApp("/search?types=ONE_DAY");
    await press("Filtrlər, seçilib: 1");
    await press("Qax");
    await press("Filtrlər, seçilib: 2");
    expect(requests.at(-1)).toContain("types=ONE_DAY&districts=qax");
    await press("Təmizlə");
    expect(await findButton("20+ elanı göstər")).toBeOnTheScreen();
  });

  it("loads the next page at the end of the list", async () => {
    await openApp("/search");
    await screen.findByText("20+ elan", {}, options);
    await fireEvent(screen.getByTestId("results"), "endReached");
    expect(await screen.findByText("40+ elan", {}, options)).toBeOnTheScreen();
    expect(requests.at(-1)).toContain("cursor=20");
  });

  it("says when nothing fits, and takes the filters away", async () => {
    await openApp("/search?q=xyz");
    expect(await findHeading("Uyğun elan tapılmadı")).toBeOnTheScreen();
    await press("Hamısını təmizlə");
    expect(await screen.findByText("20+ elan", {}, options)).toBeOnTheScreen();
  });

  it("explains a failure and tries again", async () => {
    server["GET /jobs"] = () => failure(400, "VALIDATION");
    await openApp("/search");
    expect(await findHeading("Yükləmək olmadı")).toBeOnTheScreen();
    server = {};
    await press("Yenidən yoxla");
    expect(await screen.findByText("20+ elan", {}, options)).toBeOnTheScreen();
  });

  it("says that there is no internet, and continues when it is back", async () => {
    setNetwork("NONE");
    await openApp("/search");
    expect(await findHeading("İnternet yoxdur")).toBeOnTheScreen();
    setNetwork("WIFI");
    await press("Yenidən yoxla");
    expect(await screen.findByText("20+ elan", {}, options)).toBeOnTheScreen();
  });
});

describe("login", () => {
  it("is asked for when a job is saved, then saves it and returns to the job", async () => {
    server["POST /auth/login"] = () => ok(examples.login);
    let saved = false;
    server["PUT /me/saved-jobs/cmjob00000ofisiant003"] = () => {
      saved = true;
      return { status: 204 };
    };
    server["GET /jobs/cmjob00000ofisiant003"] = () => ok({ ...getSampleJob("cmjob00000ofisiant003"), saved });
    await openApp("/job/cmjob00000ofisiant003");
    await press("Seçilmişlərə əlavə et");
    expect(screen).toHavePathname("/login");
    await logIn();
    expect(await findButton("Seçilmişlərdən çıxar")).toBeOnTheScreen();
    expect(screen).toHavePathname("/job/cmjob00000ofisiant003");
  });

  it("goes on to the application of a job after the login", async () => {
    server["POST /auth/login"] = () => ok(examples.login);
    await openApp("/job/cmjob00000ofisiant003");
    await press("Müraciət et");
    await logIn();
    await settle();
    expect(screen).toHavePathname("/job/cmjob00000ofisiant003/apply");
    await press("Geri");
    expect(screen).toHavePathname("/job/cmjob00000ofisiant003");
  });

  it("forgets what was wanted when the user turns back", async () => {
    server["POST /auth/login"] = () => ok(examples.login);
    await openApp("/job/cmjob00000ofisiant003");
    await press("Seçilmişlərə əlavə et");
    await press("Geri");
    await act(() => startSession(examples.login));
    expect(await findButton("Seçilmişlərə əlavə et")).toBeOnTheScreen();
  });

  it("explains a wrong password and too many attempts", async () => {
    server["POST /auth/login"] = () => failure(401, "UNAUTHENTICATED", { form: "invalidCredentials" });
    await openApp("/login");
    await logIn();
    expect(await screen.findByText("Email/telefon və ya şifrə yanlışdır.", {}, options)).toBeOnTheScreen();
    server["POST /auth/login"] = () => failure(429, "RATE_LIMITED", { form: "tooManyAttempts" });
    await press("Daxil ol");
    expect(await screen.findByText(/15 dəqiqə sonra/, {}, options)).toBeOnTheScreen();
  });

  it("sends an employer to the website, and keeps no login", async () => {
    const used: (string | undefined)[] = [];
    server["POST /auth/login"] = () => ok({ ...examples.login, user: { ...examples.login.user, role: "EMPLOYER" } });
    server["POST /auth/logout"] = ({ headers }) => {
      used.push(headers.Authorization);
      return { status: 204 };
    };
    const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await openApp("/login");
    await logIn();
    expect(await findHeading("Hesabın saytda səni gözləyir")).toBeOnTheScreen();
    expect(used).toEqual([`Bearer ${examples.login.token}`]);
    await press("Saytı aç");
    expect(openUrl).toHaveBeenCalledWith("https://baito.work/az/login");
    await press("Elanlara baxmağa davam et");
    await press("Profil");
    expect(heading("Hesabına daxil ol")).toBeOnTheScreen();
  });

  it("tells an admin to use the website, which the server says after the right password", async () => {
    server["POST /auth/login"] = () => failure(403, "FORBIDDEN", { form: "adminsUseWebsite" });
    await openApp("/login");
    await logIn();
    expect(await screen.findByText(/^Admin hesabları yalnız saytda işləyir/, {}, options)).toBeOnTheScreen();
    expect(button("Saytı aç")).toBeOnTheScreen();
    await press("Elanlara baxmağa davam et");
    await press("Profil");
    expect(heading("Hesabına daxil ol")).toBeOnTheScreen();
  });

  it("checks a registration before sending it, then shows what the server says", async () => {
    server["POST /auth/register"] = () => failure(422, "VALIDATION", { email: "emailTaken" });
    await openApp("/register");
    await press("Qeydiyyatdan keç");
    expect(screen.getByText("Davam etmək üçün qaydaları qəbul et.")).toBeOnTheScreen();
    expect(requests.filter((request) => request.startsWith("POST"))).toEqual([]);

    await type("Ad və soyad", "Əli Məmmədov");
    await type("Email", "ali@example.com");
    await type("Şifrə", "example-1234");
    await fireEvent.press(screen.getByRole("checkbox"));
    await press("Qeydiyyatdan keç");
    expect(await screen.findByText("Bu email ilə artıq hesab var.", {}, options)).toBeOnTheScreen();
  });

  it("asks for a new password without revealing whether the account exists", async () => {
    let sent: unknown;
    server["POST /auth/password-reset"] = ({ body }) => {
      sent = body;
      return { status: 204 };
    };
    await openApp("/forgot-password");
    await type("Email", "ali@example.com");
    await press("Link göndər");
    expect(await findHeading("Emailini yoxla")).toBeOnTheScreen();
    expect(sent).toEqual({ email: "ali@example.com", locale: "az" });
  });
});

describe("near the user", () => {
  it("says why before the phone asks, then shows the nearest jobs", async () => {
    setLocation("ask", "granted");
    await openApp();
    await press("Yaxındakı işləri göstər");
    expect(await findHeading("Yaxındakı işləri tapaq")).toBeOnTheScreen();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    await press("Davam et");
    expect((await screen.findAllByText(/^· 640 m/, {}, options)).length).toBeGreaterThan(0);
    expect(requests).toContain("GET /jobs?sort=distance&radiusKm=50&limit=3");
    expect(positions["GET /jobs"]).toBe("41.635,46.643");
  });

  it("asks nothing on its own, and uses a permission given before", async () => {
    await openApp();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(positions).toEqual({});
    await cleanup();
    setLocation("granted");
    await openApp();
    expect((await screen.findAllByText(/^· 640 m/, {}, options)).length).toBeGreaterThan(0);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it("never writes the position to the phone or into an address", async () => {
    setLocation("granted");
    await openApp();
    await screen.findAllByText(/^· 640 m/, {}, options);
    await press("Xəritə");
    const keys = await AsyncStorage.getAllKeys();
    const stored = JSON.stringify(await AsyncStorage.multiGet(keys));
    expect(stored).not.toMatch(/41\.63[45]|46\.643/);
    expect(requests.join()).not.toMatch(/41\.63\d|46\.64\d/);
    expect(positions).not.toHaveProperty("GET /jobs/map");
  });

  it("goes on without the position when the user refuses", async () => {
    await openApp("/search");
    await press("Ən yaxın");
    await press("Davam et");
    expect(await findHeading("Yerini bilmədən də olar")).toBeOnTheScreen();
    expect(button("Ayarları aç")).toBeOnTheScreen();
    await press("Onsuz davam et");
    expect(screen.getByText("20+ elan")).toBeOnTheScreen();
    expect(requests.join()).not.toContain("sort=distance");
    expect(positions).toEqual({});
  });

  it("sorts the search by distance, and starts again when the server lost its place", async () => {
    setLocation("granted");
    await openApp("/search");
    await screen.findByText("20+ elan", {}, options);
    await press("Ən yaxın");
    await settle();
    expect(requests.at(-1)).toBe("GET /jobs?sort=distance");

    server["GET /jobs"] = () => failure(422, "VALIDATION", { cursor: "invalid" });
    await fireEvent(screen.getByTestId("results"), "endReached");
    server = {};
    await press("Yenidən yoxla");
    await settle();
    expect(screen.getByText("20+ elan")).toBeOnTheScreen();
    expect(requests.at(-1)).toBe("GET /jobs?sort=distance");
  });
});

describe("the map", () => {
  const pin = (id: string, title: string, latitude: number, approximate = false) => ({
    ...examples.getJobsMap.items[0]!,
    id,
    title,
    position: { latitude, longitude: 47.17, approximate },
  });
  const moveMap = (latitude: number, delta: number) =>
    fireEvent(screen.getByTestId("map"), "regionChangeComplete", {
      latitude,
      longitude: 47.17,
      latitudeDelta: delta,
      longitudeDelta: delta,
    });

  it("shows a job when its pay is pressed, and opens it", async () => {
    server["GET /jobs/map"] = () => ok({ items: [pin("cmjob000000satis00001", "Satış məsləhətçisi", 41.2)], truncated: false });
    await openApp("/map");
    await press("Satış məsləhətçisi, 450–600\u00A0₼, Şəki yaxınlığında");
    expect(await screen.findByText("Bərəkət Market", {}, options)).toBeOnTheScreen();
    await press(/Bərəkət Market/);
    expect(screen).toHavePathname("/job/cmjob000000satis00001");
  });

  it("zooms into jobs that are close together, and lists those in one place", async () => {
    server["GET /jobs/map"] = () => ok({ items: [pin("a", "Kassir", 41.2), pin("b", "Satıcı", 41.21)], truncated: false });
    const { animateToRegion } = Maps as unknown as { animateToRegion: jest.Mock };
    animateToRegion.mockClear();
    await openApp("/map");
    await press("2 iş, Şəki yaxınlığında");
    expect(animateToRegion).toHaveBeenCalledTimes(1);
    await cleanup();

    server["GET /jobs/map"] = () => ok({ items: [pin("a", "Kassir", 41.2), pin("b", "Satıcı", 41.2)], truncated: false });
    await openApp("/map");
    await press("2 iş, Şəki yaxınlığında");
    expect(await findHeading("Bu yerdə 2 iş")).toBeOnTheScreen();
    expect(button(/^Kassir/)).toBeOnTheScreen();
  });

  it("draws a circle where the place is not exact", async () => {
    server["GET /jobs/map"] = () => ok({ items: [pin("a", "Kassir", 41.2, true), pin("b", "Satıcı", 41.3)], truncated: false });
    await openApp("/map");
    await findButton(/^2 iş|^Kassir/);
    await moveMap(41.25, 0.2);
    expect(screen.getAllByTestId("circle")).toHaveLength(1);
    expect(screen.getByTestId("circle")).toHaveProp("radius", 1000);
  });

  it("says that a private person's place is approximate, on the pin and on its card", async () => {
    server["GET /jobs/map"] = () => ok({ items: [pin("a", "Kassir", 41.2, true)], truncated: false });
    // The rest of the job never arrives
    server["GET /jobs/a"] = () => failure(500, "INTERNAL");
    await openApp("/map");
    expect(await screen.findByText("≈ 450–600\u00A0₼", {}, options)).toBeOnTheScreen();
    await press("Kassir, 450–600\u00A0₼, Şəki yaxınlığında, Yer təxminidir");
    expect(await screen.findByText("Yer təxminidir", {}, options)).toBeOnTheScreen();
    expect(button("Tam ştat, Kassir, Yer təxminidir, 450–600\u00A0₼")).toBeOnTheScreen();
  });

  it("explains the location question, which can be closed without answering", async () => {
    await openApp("/map");
    await press("Yaxındakı işləri göstər");
    expect(await findHeading("Yaxındakı işləri tapaq")).toBeOnTheScreen();
    await press("Bağla");
    expect(screen.queryByRole("header", { name: "Yaxındakı işləri tapaq" })).toBeNull();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it("searches another area when asked to", async () => {
    await openApp("/map");
    await screen.findAllByTestId("pin", {}, options);
    const searches = () => requests.filter((request) => request.startsWith("GET /jobs/map"));
    expect(searches()).toHaveLength(1);
    // The map reports what it shows after opening; only what the user moves is searched on request
    await moveMap(40.3, 0.2);
    await moveMap(52, 0.2);
    expect(searches()).toHaveLength(1);
    server["GET /jobs/map"] = () => ok({ items: [], truncated: false });
    await press("Bu ərazidə axtar");
    expect(await screen.findByText(/^Bu ərazidə iş yoxdur/, {}, options)).toBeOnTheScreen();
    expect(searches()).toHaveLength(2);
  });

  it("works after the position was refused", async () => {
    setLocation("refused");
    await openApp("/map");
    await press("Yaxındakı işləri göstər");
    expect(await findHeading("Yerini bilmədən də olar")).toBeOnTheScreen();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    await press("Onsuz davam et");
    expect(await screen.findAllByTestId("pin", {}, options)).not.toHaveLength(0);
  });
});

describe("applying", () => {
  const salesJob = "cmjob000000satis00001";
  const picked = (name: string, size = 1000) =>
    jest.mocked(getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [{ name, size, uri: "file:///cache/cv", lastModified: 0 }],
    });
  const { upload, deleteFile } = FileSystem as unknown as { upload: jest.Mock; deleteFile: jest.Mock };

  beforeEach(async () => {
    upload.mockClear();
    deleteFile.mockClear();
    await startSession(examples.login);
  });

  it("needs a CV for a full-time job, uploads it, and sends the message", async () => {
    let resume: typeof examples.getMe.resume = null;
    let sent: unknown;
    server["GET /me"] = () => ok({ ...examples.getMe, resume });
    server["POST /uploads"] = ({ body }) => {
      expect(body).toEqual({ purpose: "RESUME", fileName: "CV.PDF", mimeType: "application/pdf", size: 1000 });
      return { status: 201, body: examples.createUpload };
    };
    server[`POST /uploads/${examples.createUpload.id}/complete`] = () => ok(examples.completeUpload);
    server["PUT /me/resume"] = () => {
      resume = examples.getMe.resume;
      return ok({ resume });
    };
    server[`POST /jobs/${salesJob}/applications`] = ({ body }) => {
      sent = body;
      return { status: 201, body: examples.apply };
    };
    await openApp(`/job/${salesJob}`);
    await press("Müraciət et");
    expect(screen).toHavePathname(`/job/${salesJob}/apply`);
    await findButton("CV yüklə");
    await press("Müraciəti göndər");
    expect(await screen.findByText("Bu işə müraciət üçün CV lazımdır.", {}, options)).toBeOnTheScreen();
    expect(sent).toBeUndefined();

    picked("CV.PDF");
    await press("CV yüklə");
    expect(await screen.findByText("Əli_Məmmədov_CV.pdf", {}, options)).toBeOnTheScreen();
    expect(screen.queryByText("Bu işə müraciət üçün CV lazımdır.")).toBeNull();
    const [uri, url, { headers }] = upload.mock.calls[0];
    expect([uri, url]).toEqual(["file:///cache/cv", examples.createUpload.url]);
    // The storage must not learn the login
    expect(headers).toEqual(examples.createUpload.headers);
    expect(deleteFile).toHaveBeenCalledWith("file:///cache/cv");

    await type("İşəgötürənə mesaj (istəyə bağlı)", "Salam!");
    await press("Müraciəti göndər");
    expect(await findHeading("Müraciətin göndərildi")).toBeOnTheScreen();
    expect(sent).toEqual({ message: "Salam!" });
    await press("Elana qayıt");
    expect(await screen.findByText("Göndərilib", {}, options)).toBeOnTheScreen();
  });

  it("explains a file that does not fit, and a failed upload", async () => {
    server["GET /me"] = () => ok({ ...examples.getMe, resume: null });
    await openApp(`/job/${salesJob}/apply`);
    picked("foto.jpg");
    await press("CV yüklə");
    expect(await screen.findByText("Fayl PDF, DOC və ya DOCX olmalıdır.", {}, options)).toBeOnTheScreen();
    picked("cv.docx", 6_000_000);
    await press("CV yüklə");
    expect(await screen.findByText("Fayl çox böyükdür (ən çox 5 MB).", {}, options)).toBeOnTheScreen();
    expect(requests.join()).not.toContain("/uploads");

    picked("cv.docx");
    server["POST /uploads"] = () => ({ status: 201, body: examples.createUpload });
    upload.mockResolvedValueOnce({ status: 500, body: "", headers: {} });
    await press("CV yüklə");
    expect((await screen.findAllByRole("alert", {}, options)).length).toBeGreaterThan(0);
    expect(deleteFile).toHaveBeenCalledTimes(1);
  });

  it("explains a job that was closed meanwhile", async () => {
    server[`POST /jobs/${salesJob}/applications`] = () => failure(404, "NOT_FOUND", { form: "jobUnavailable" });
    await openApp(`/job/${salesJob}/apply`);
    await findButton("Başqa CV seç");
    await press("Müraciəti göndər");
    expect(await screen.findByText("Bu elan artıq bağlanıb.", {}, options)).toBeOnTheScreen();
  });

  it("explains a one-day job whose work has started, on its page and when applying", async () => {
    const text = "İş artıq başlayıb, müraciət qəbul olunmur.";
    server[`POST /jobs/${salesJob}/applications`] = () => failure(404, "NOT_FOUND", { form: "jobStarted" });
    await openApp(`/job/${salesJob}/apply`);
    await findButton("Başqa CV seç");
    await press("Müraciəti göndər");
    expect(await screen.findByText(text, {}, options)).toBeOnTheScreen();
    await cleanup();
    server[`GET /jobs/${salesJob}`] = () => failure(404, "NOT_FOUND", { form: "jobStarted" });
    await openApp(`/job/${salesJob}`);
    expect(await screen.findByText(text, {}, options)).toBeOnTheScreen();
    expect(screen.queryByText("Bu elan tapılmadı")).toBeNull();
  });

  it("is open again after the application was withdrawn", async () => {
    const job = { ...getSampleJob(salesJob), myApplication: { id: "a", status: "WITHDRAWN", createdAt: "2026-12-24T10:00:00.000Z" } };
    server[`GET /jobs/${salesJob}`] = () => ok(job);
    await openApp(`/job/${salesJob}`);
    expect(await findButton("Müraciət et")).toBeOnTheScreen();
    expect(screen.getByText("Geri götürülüb")).toBeOnTheScreen();
  });

  it("takes an application back after asking, and hides the private address again", async () => {
    const yardJob = getSampleJob("cmjob000000heyet00002")!;
    const { address: _hidden, ...job } = yardJob;
    let status = "ACCEPTED";
    const withdrawn = () => ({ ...examples.getMyApplications.items[0]!, id: "a", status });
    server[`GET /jobs/${yardJob.id}`] = () =>
      ok({ ...job, address: status === "ACCEPTED" ? "Nizami küçəsi 5, Car" : null, myApplication: { id: "a", status, createdAt: "2026-12-24T10:00:00.000Z" } });
    server["POST /me/applications/a/withdraw"] = () => {
      status = "WITHDRAWN";
      return ok(withdrawn());
    };
    await openApp(`/job/${yardJob.id}`);
    expect(await screen.findByText("Nizami küçəsi 5, Car", {}, options)).toBeOnTheScreen();
    await press(/^Müraciəti geri götür: /);
    await press("Ləğv et");
    expect(status).toBe("ACCEPTED");
    await press(/^Müraciəti geri götür: /);
    await press("Bəli, geri götür");
    expect(await findButton("Müraciət et")).toBeOnTheScreen();
    expect(screen.getByText("Geri götürülüb")).toBeOnTheScreen();
    expect(screen.queryByText("Nizami küçəsi 5, Car")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Müraciəti geri götür/ })).toBeNull();
  });

  it("shows a private person's address only where the API gives it", async () => {
    const yardJob = getSampleJob("cmjob000000heyet00002")!;
    await openApp(`/job/${yardJob.id}`);
    expect(await screen.findByText(/^Yer təxminidir/, {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Yolu göstər" })).toBeNull();
    await cleanup();
    const myApplication = { id: "a", status: "ACCEPTED", createdAt: "2026-12-24T10:00:00.000Z" };
    server[`GET /jobs/${yardJob.id}`] = () => ok({ ...yardJob, myApplication, address: "Nizami küçəsi 5, Car" });
    await openApp(`/job/${yardJob.id}`);
    expect(await screen.findByText("Nizami küçəsi 5, Car", {}, options)).toBeOnTheScreen();
    expect(screen.getByText(/^Bu ünvan yalnız sənə göstərilir/)).toBeOnTheScreen();
  });
});

describe("with an account", () => {
  beforeEach(() => startSession(examples.login));

  it("lists the applications, also with a status it does not know", async () => {
    const [first] = examples.getMyApplications.items;
    const withStatus = (id: string, status: string) => ({ ...first, id, status });
    server["GET /me/applications"] = () => ok({ items: [first, withStatus("b", "WITHDRAWN"), withStatus("c", "ON_HOLD")], nextCursor: null });
    await openApp("/applications");
    expect(await screen.findByText("Baxılıb", {}, options)).toBeOnTheScreen();
    expect(screen.getByText("Geri götürülüb")).toBeOnTheScreen();
    expect(screen.getByText("Statusu saytda yoxla")).toBeOnTheScreen();
  });

  describe("an accepted application", () => {
    const hired = examples.getMyApplications.items[2]!;
    const list = (...items: object[]) => {
      server["GET /me/applications"] = () => ok({ items, nextCursor: null });
      return openApp("/applications");
    };

    it("says when and where to work after the job was closed, and calls the employer", async () => {
      const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
      await list(hired);
      expect(await screen.findByText("Səni işə qəbul ediblər.", {}, options)).toBeOnTheScreen();
      expect(screen.getByText(/26 dekabr.* · 09:00–14:00$/)).toBeOnTheScreen();
      expect(screen.getByText("Car, Zaqatala")).toBeOnTheScreen();
      expect(screen.getByText("Nizami küçəsi 5, Car")).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: /^Elana bax/ })).toBeNull();
      await press("Zəng et: +994500000001");
      expect(openUrl).toHaveBeenLastCalledWith("tel:+994500000001");
    });

    it("opens the chat where the employer chose WhatsApp", async () => {
      const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
      await list({ ...hired, work: { ...hired.work, contact: jobContactExamples.WHATSAPP } });
      await press("WhatsApp-da yaz: +994500000001");
      expect(openUrl).toHaveBeenLastCalledWith("https://wa.me/994500000001");
    });

    it.each([
      ["applications only", jobContactExamples.SITE_ONLY],
      ["a way that this version does not know", { method: "PIGEON", phone: "+994500000001" }],
    ])("has no number for %s, and no date for a job without one", async (_name, contact) => {
      await list({ ...hired, address: null, work: { ...hired.work, workStart: null, durationHours: null, contact } });
      expect(await screen.findByText("İşəgötürən səninlə əlaqə saxlayacaq.", {}, options)).toBeOnTheScreen();
      expect(screen.getByText("Car, Zaqatala")).toBeOnTheScreen();
      expect(screen.queryByText(/994|Zəng et|WhatsApp|Tarix|küçəsi/)).toBeNull();
    });

    it("says nothing of it for the others", async () => {
      const [waiting, completed] = examples.getMyApplications.items;
      await list(waiting!, completed!);
      expect(await screen.findByText("Baxılıb", {}, options)).toBeOnTheScreen();
      expect(screen.queryByText(/işə qəbul ediblər|əlaqə saxlayacaq|Zəng et/)).toBeNull();
    });
  });

  it("offers to withdraw only what can be withdrawn, and explains a refusal", async () => {
    const [first, completed] = examples.getMyApplications.items;
    const items = [first, completed, { ...first!, id: "b", status: "REJECTED" }, { ...first!, id: "c", status: "WITHDRAWN" }];
    server["GET /me/applications"] = () => ok({ items, nextCursor: null });
    server[`POST /me/applications/${first!.id}/withdraw`] = () => failure(409, "CONFLICT", { form: "notWithdrawable" });
    await openApp("/applications");
    await findButton(/^Müraciəti geri götür: /);
    expect(screen.getAllByRole("button", { name: /^Müraciəti geri götür: / })).toHaveLength(1);
    expect(screen.getByText("Bu müraciəti 24 dek tarixində geri götürmüsən. İstəsən, yenidən müraciət edə bilərsən.")).toBeOnTheScreen();
    await press(/^Müraciəti geri götür: /);
    await press("Bəli, geri götür");
    expect(await screen.findByText(/^Bu müraciəti artıq geri götürmək olmaz/, {}, options)).toBeOnTheScreen();

    server[`POST /me/applications/${first!.id}/withdraw`] = () => {
      items[0] = { ...first!, status: "WITHDRAWN" as never };
      return ok(items[0]);
    };
    await press("Bəli, geri götür");
    await settle();
    expect(screen.queryByRole("button", { name: /^Müraciəti geri götür: / })).toBeNull();
    expect(screen.getAllByText("Geri götürülüb")).toHaveLength(2);
  });

  it("lists the saved jobs, and does not open a closed one", async () => {
    await openApp("/saved");
    expect(await findButton(/^Satış məsləhətçisi/)).toBeEnabled();
    expect(button(/^Elan bağlanıb\. Qabyuyan/)).toBeDisabled();
  });

  it("puts the heart back when saving fails", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    server["PUT /me/saved-jobs/cmjob00000ofisiant003"] = () => failure(400, "VALIDATION");
    await openApp("/job/cmjob00000ofisiant003");
    await press("Seçilmişlərə əlavə et");
    expect(await findButton("Seçilmişlərə əlavə et")).toBeOnTheScreen();
    expect(alert).toHaveBeenCalledWith("Elanı saxlamaq olmadı", expect.any(String));
  });

  it("shows the profile as the server has it now", async () => {
    server["GET /me"] = () => ok({ ...examples.getMe, name: "Əli M. Məmmədov" });
    await openApp("/profile");
    expect(await findHeading("Əli M. Məmmədov")).toBeOnTheScreen();
    expect(screen.getByText("Əli_Məmmədov_CV.pdf")).toBeOnTheScreen();
  });

  it("lists the devices and logs one out", async () => {
    const other = examples.getSessions.items.find((session) => !session.current)!;
    const ended: string[] = [];
    server[`DELETE /me/sessions/${other.id}`] = () => {
      ended.push(other.id);
      return { status: 204 };
    };
    await openApp("/devices");
    expect(await screen.findByText("Bu cihaz", {}, options)).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole("button", { name: /^Hesabdan çıxar: / })[0]!);
    await press("Çıxar");
    await screen.findByText("Bu cihaz", {}, options);
    expect(ended).toHaveLength(1);
  });

  it("logs out, and forgets the searches", async () => {
    recentSearches.set(["kassir"]);
    await openApp("/profile");
    expect(await findHeading("Əli Məmmədov")).toBeOnTheScreen();
    await press("Çıxış");
    await fireEvent.press(screen.getAllByRole("button", { name: "Çıxış" }).at(-1)!);
    expect(await findHeading("Hesabına daxil ol")).toBeOnTheScreen();
    expect(requests).toContain("POST /auth/logout");
    expect(recentSearches.get()).toEqual([]);
  });

  it("says that the login has ended when the server refuses it", async () => {
    server["GET /me/sessions"] = () => failure(401, "UNAUTHENTICATED");
    await openApp("/devices");
    expect(await screen.findByText(/^Hesabdan çıxmısan/, {}, options)).toBeOnTheScreen();
  });
});

it("asks for an update when the server no longer knows this version", async () => {
  server["GET /jobs"] = () => failure(426, "UPDATE_REQUIRED");
  await openApp();
  expect(await findHeading("Tətbiqi yenilə")).toBeOnTheScreen();
});

describe("the profile", () => {
  const { upload, deleteFile } = FileSystem as unknown as { upload: jest.Mock; deleteFile: jest.Mock };
  const { resize } = ImageManipulator as unknown as { resize: jest.Mock };
  const me = examples.getMe;
  const pickImages = (...sizes: [number, number][]) =>
    jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: sizes.map(([width, height], index) => ({ uri: `file:///cache/IMG_${index}.HEIC`, width, height }) as ImagePickerAsset),
    });

  /** The uploads a test makes get the ids upload-1, upload-2 and so on */
  function acceptUploads() {
    const announced: unknown[] = [];
    server["POST /uploads"] = ({ body }) => {
      announced.push(body);
      const id = `upload-${announced.length}`;
      server[`POST /uploads/${id}/complete`] = () => ok({ ...examples.completeUpload, id });
      return { status: 201, body: { ...examples.createUpload, id } };
    };
    return announced;
  }

  beforeEach(async () => {
    upload.mockClear();
    deleteFile.mockClear();
    resize.mockClear();
    await startSession(examples.login);
  });

  it("sums up the work profile, or invites to make one", async () => {
    await openApp("/profile");
    expect(await screen.findByText("İşəgötürənlərə görünür", {}, options)).toBeOnTheScreen();
    expect(screen.getByText("Ofisiant")).toBeOnTheScreen();
    expect(screen.getByText("Zaqatala şəhəri · 3,50\u00A0₼ / saat")).toBeOnTheScreen();
    expect(screen.getByText("Boş günlər: C., Ş., B.")).toBeOnTheScreen();
    await cleanup();
    server["GET /me"] = () => ok({ ...me, workerProfile: null });
    await openApp("/profile");
    expect(await findButton("İş profili yarat")).toBeOnTheScreen();
  });

  it("removes the CV after asking", async () => {
    let resume: typeof me.resume | null = me.resume;
    let sent: unknown;
    server["GET /me"] = () => ok({ ...me, resume });
    server["PUT /me/resume"] = ({ body }) => {
      sent = body;
      resume = null;
      return ok({ resume });
    };
    await openApp("/profile");
    await press("CV-ni sil");
    expect(await screen.findByText(/^Göndərdiyin müraciətlərdə CV qalacaq/, {}, options)).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole("button", { name: "CV-ni sil" }).at(-1)!);
    expect(await screen.findByText("CV yoxdur", {}, options)).toBeOnTheScreen();
    expect(sent).toEqual({ uploadId: null });
  });

  it("changes the contacts, and shows what is wrong at its field", async () => {
    let sent: unknown;
    server["PATCH /me"] = ({ body }) => {
      sent = body;
      return failure(400, "VALIDATION", { instagram: "socialInvalid" });
    };
    await openApp("/account");
    await screen.findByLabelText("Ad və soyad", {}, options);
    // It has a screen of its own
    expect(screen.queryByLabelText("WhatsApp")).toBeNull();
    await type("Ad və soyad", "Əli 2");
    await press("Yadda saxla");
    expect(await screen.findByText(/^Ad yalnız hərflərdən/, {}, options)).toBeOnTheScreen();
    expect(screen.getByText(/^Yadda saxlanmadı/)).toBeOnTheScreen();
    expect(sent).toBeUndefined();

    await type("Ad və soyad", "Əli Məmmədli");
    await type("Instagram", "a b");
    await press("Yadda saxla");
    expect(await screen.findByText("Instagram istifadəçi adı və ya linki düzgün deyil.", {}, options)).toBeOnTheScreen();
    expect(sent).toMatchObject({ name: "Əli Məmmədli", socialLinks: { instagram: "a b", facebook: null } });
    expect(sent).not.toHaveProperty("socialLinks.whatsapp");

    server["PATCH /me"] = () => ok({ ...me, name: "Əli Məmmədli" });
    server["GET /me"] = () => ok({ ...me, name: "Əli Məmmədli" });
    await type("Instagram", "");
    await press("Yadda saxla");
    await settle();
    expect(screen).not.toHavePathname("/account");
    // Also after the next start of the app, before the server answers
    await cleanup();
    restartSession();
    await openApp("/profile");
    expect(await findHeading("Əli Məmmədli")).toBeOnTheScreen();
  });

  it("asks for the password only when the email or phone changes, and keeps what was typed", async () => {
    const sent: Record<string, unknown>[] = [];
    server["PATCH /me"] = ({ body }) => {
      sent.push(body as Record<string, unknown>);
      return failure(422, "VALIDATION", { currentPassword: "currentPasswordWrong" });
    };
    await openApp("/account");
    await screen.findByLabelText("Mobil nömrə", {}, options);
    expect(screen.queryByLabelText("Hazırkı şifrən")).toBeNull();
    // The same number written differently
    await type("Mobil nömrə", me.phone!.replace("+994", "0"));
    expect(screen.queryByLabelText("Hazırkı şifrən")).toBeNull();

    await type("Mobil nömrə", "055 765 43 21");
    await press("Yadda saxla");
    expect(await screen.findByText("Email və ya telefonu dəyişmək üçün hazırkı şifrəni yaz.", {}, options)).toBeOnTheScreen();
    expect(sent).toEqual([]);

    await type("Hazırkı şifrən", "wrong-1234");
    await press("Yadda saxla");
    expect(await screen.findByText("Şifrə yanlışdır.", {}, options)).toBeOnTheScreen();
    expect(screen.getByLabelText("Mobil nömrə")).toHaveProp("value", "055 765 43 21");
    expect(sent).toMatchObject([{ phone: "055 765 43 21", currentPassword: "wrong-1234", locale: "az" }]);

    server["PATCH /me"] = ({ body }) => {
      sent.push(body as Record<string, unknown>);
      return ok({ ...me, phone: "+994557654321" });
    };
    await type("Hazırkı şifrən", "right-1234");
    await press("Yadda saxla");
    await settle();
    expect(sent[1]).toMatchObject({ currentPassword: "right-1234" });
    expect(screen).not.toHavePathname("/account");
  });

  it("asks for the password with the first phone of a work profile", async () => {
    server["GET /me"] = () => ok({ ...me, phone: null });
    let sent: unknown;
    server["PUT /me/worker-profile"] = ({ body }) => {
      sent = body;
      return ok(me);
    };
    await openApp("/work-profile");
    await screen.findByLabelText("Mobil nömrə", {}, options);
    expect(screen.queryByLabelText("Hazırkı şifrən")).toBeNull();
    await type("Mobil nömrə", "055 765 43 21");
    await press("Yadda saxla");
    expect(await screen.findByText("Email və ya telefonu dəyişmək üçün hazırkı şifrəni yaz.", {}, options)).toBeOnTheScreen();
    expect(sent).toBeUndefined();
    await type("Hazırkı şifrən", "right-1234");
    await press("Yadda saxla");
    await settle();
    expect(sent).toMatchObject({ phone: "055 765 43 21", currentPassword: "right-1234" });
  });

  it("shows the phone and the password in the work profile when the number was changed elsewhere", async () => {
    server["PUT /me/worker-profile"] = () => failure(422, "VALIDATION", { currentPassword: "currentPasswordRequired" });
    await openApp("/work-profile");
    await screen.findByLabelText("Qısa məlumat (istəyə bağlı)", {}, options);
    expect(screen.queryByLabelText("Mobil nömrə")).toBeNull();
    await press("Yadda saxla");
    expect(await screen.findByLabelText("Hazırkı şifrən", {}, options)).toBeOnTheScreen();
    expect(screen.getByLabelText("Mobil nömrə")).toHaveProp("value", me.phone);
    await type("Hazırkı şifrən", "a");
    await type("Hazırkı şifrən", "");
    expect(screen.getByLabelText("Hazırkı şifrən")).toBeOnTheScreen();
  });

  it("sends a photo smaller, as a JPEG and without its name, and forgets it", async () => {
    const announced = acceptUploads();
    let sent: unknown;
    server["PUT /me/avatar"] = ({ body }) => {
      sent = body;
      return ok(examples.setAvatar);
    };
    await openApp("/account");
    pickImages([4000, 3000]);
    await press("Şəkli dəyiş");
    await settle();
    expect(resize).toHaveBeenCalledWith({ width: 800 });
    expect(announced).toEqual([{ purpose: "AVATAR", fileName: "photo.jpg", mimeType: "image/jpeg", size: 1000 }]);
    expect(sent).toEqual({ uploadId: "upload-1" });
    expect(upload.mock.calls[0][2].headers).toEqual(examples.createUpload.headers);
    expect(deleteFile).toHaveBeenCalledWith("file:///cache/IMG_0.HEIC");
    expect(deleteFile).toHaveBeenCalledWith(upload.mock.calls[0][0]);
  });

  it("removes the photo after asking", async () => {
    let avatar: typeof me.avatar = examples.setAvatar.avatar;
    let sent: unknown;
    server["GET /me"] = () => ok({ ...me, avatar });
    server["PUT /me/avatar"] = () => failure(500, "INTERNAL");
    await openApp("/account");
    await press("Şəkli sil");
    expect(await findHeading("Profil şəkli silinsin?")).toBeOnTheScreen();
    expect(requests).not.toContain("PUT /me/avatar");
    await press("Ləğv et");
    await press("Şəkli sil");
    server["PUT /me/avatar"] = ({ body }) => {
      sent = body;
      avatar = null;
      return ok({ avatar });
    };
    await fireEvent.press(screen.getAllByRole("button", { name: "Şəkli sil" }).at(-1)!);
    expect(await findButton("Şəkil seç")).toBeOnTheScreen();
    expect(sent).toEqual({ uploadId: null });
    expect(screen.queryByRole("button", { name: "Şəkli sil" })).toBeNull();
  });

  it("makes a work profile, which needs a profession, a district and a job type", async () => {
    server["GET /me"] = () => ok({ ...me, workerProfile: null });
    let sent: unknown;
    server["PUT /me/worker-profile"] = ({ body }) => {
      sent = body;
      return ok(me);
    };
    await openApp("/work-profile");
    await press("Yadda saxla");
    for (const text of ["Əsas peşəni seç.", "Rayonu seç.", "Ən azı bir iş növü seç."]) {
      expect(await screen.findByText(text, {}, options)).toBeOnTheScreen();
    }
    expect(sent).toBeUndefined();

    await press("Əsas peşə: Seç");
    await fireEvent.press(await screen.findByRole("radio", { name: "Fəhlə" }, options));
    await press("Yaşadığın rayon: Seç");
    await fireEvent.press(await screen.findByRole("radio", { name: "Zaqatala" }, options));
    await press("Qəsəbə və ya kənd (istəyə bağlı): Seç");
    await fireEvent.press(await screen.findByRole("radio", { name: "Car" }, options));
    await press("Bir günlük");
    await press("bazar");
    await press("bazar ertəsi");
    await type("Gözlədiyin qazanc, ₼ (istəyə bağlı)", "45,50");
    await press("Günlük");
    await type("Təcrübə, il (istəyə bağlı)", "3");
    await press("Yadda saxla");
    await settle();
    expect(sent).toMatchObject({
      name: me.name,
      phone: me.phone,
      socialLinks: { instagram: "@ali.mammadov", whatsapp: "+994501110001", telegram: null },
      primaryProfession: "laborer",
      district: "zaqatala",
      locationId: 4117,
      workTypes: ["ONE_DAY"],
      availableDays: ["MON", "SUN"],
      expectedPay: { amount: 45.5, period: "DAY" },
      experienceYears: 3,
      visible: false,
    });
    expect(screen).not.toHavePathname("/work-profile");
  });

  it("keeps everything it does not change, and adds and removes photos of the work", async () => {
    const kept = [1, 2, 3].map((number) => ({ id: `kept-${number}`, url: `https://example.com/${number}.jpg` }));
    server["GET /me"] = () => ok({ ...me, workerProfile: { ...me.workerProfile!, portfolio: kept } });
    acceptUploads();
    let sent: Record<string, unknown> = {};
    server["PUT /me/worker-profile"] = ({ body }) => {
      sent = body as typeof sent;
      return ok(me);
    };
    await openApp("/work-profile");
    await press("Sil: şəkil 2");
    pickImages([1000, 3000], [1000, 900]);
    await press("Şəkil əlavə et");
    await settle();
    expect(resize).toHaveBeenCalledTimes(1);
    expect(resize).toHaveBeenCalledWith({ height: 1600 });
    expect(launchImageLibraryAsync).toHaveBeenLastCalledWith(expect.objectContaining({ selectionLimit: 3, exif: false }));
    await press("Yadda saxla");
    await settle();
    const { portfolio: _portfolio, place, updatedAt: _updatedAt, ...unchanged } = me.workerProfile!;
    expect(sent).toMatchObject({
      ...unchanged,
      certificates: "",
      district: place.district,
      locationId: place.locationId,
      portfolioImageIds: ["kept-1", "kept-3"],
      portfolioUploadIds: ["upload-1", "upload-2"],
    });
  });

  it("asks before it drops unsaved changes", async () => {
    await openApp("/profile");
    await press("İş profilini dəyiş");
    await screen.findByLabelText("Qısa məlumat (istəyə bağlı)", {}, options);
    await type("Qısa məlumat (istəyə bağlı)", "Yeni mətn");
    await press("Geri");
    expect(await findHeading("Dəyişikliklər itsin?")).toBeOnTheScreen();
    await press("Ləğv et");
    expect(screen).toHavePathname("/work-profile");
    await press("Geri");
    await press("Saxlamadan çıx");
    await settle();
    expect(screen).toHavePathname("/profile");
  });
});

describe("notifications", () => {
  const [offered] = examples.getNotifications.items;
  const page = (items: unknown[], unreadCount: number) => ok({ items, nextCursor: null, unreadCount });

  beforeEach(() => startSession(examples.login));

  it("says what happened, for every type and also for one it does not know", async () => {
    const types = ["NEW_OFFER", "NEW_APPLICATION", "APPLICATION_WITHDRAWN", "OFFER_REPLY", "JOB_ARCHIVED", "SOMETHING_NEW"];
    const answers = ["ACCEPTED", "REVIEWED", "REJECTED", "ON_HOLD"];
    const base = { ...offered!, actorName: "Bərəkət Market", offer: null, application: null, job: null, read: true };
    server["GET /me"] = () => ok({ ...examples.getMe, unreadNotifications: 0 });
    server["GET /me/notifications"] = () =>
      page(
        [
          ...types.map((type) => ({ ...base, id: type, type })),
          ...answers.map((status) => ({ ...base, id: status, type: "APPLICATION_STATUS", application: { id: "a", status } })),
        ],
        0,
      );
    await openApp("/notifications");
    expect(await screen.findByText("Bərəkət Market sənə iş təklif edir", {}, options)).toBeOnTheScreen();
    for (const text of [
      "Bərəkət Market elanına müraciət etdi",
      "Bərəkət Market müraciətini geri götürdü",
      "Bərəkət Market təklifinə cavab verdi",
      "Elanının müddəti bitdi",
      "Bərəkət Market müraciətini qəbul etdi",
      "Bərəkət Market müraciətinə baxdı",
      "Bərəkət Market müraciətinə rədd cavabı verdi",
      "Müraciətinin statusu dəyişdi",
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByText("Yeni bildirişin var")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Hamısını oxunmuş et" })).toBeNull();
    // Nothing to open for these
    await press(/^Elanının müddəti bitdi/);
    expect(screen).toHavePathname("/notifications");
  });

  it("says what an admin decided about a job, with the reason when there is one", async () => {
    const base = { ...offered!, actorName: null, offer: null, job: { id: "j", title: "Kassir" } };
    server["GET /me/notifications"] = () =>
      page(
        [
          { ...base, id: "1", type: "JOB_APPROVED" },
          { ...base, id: "2", type: "JOB_REJECTED" },
          { ...base, id: "3", type: "JOB_REJECTED", rejectReason: "Maaş yazılmayıb" },
        ],
        3,
      );
    await openApp("/notifications");
    expect(await screen.findByText("Elanın təsdiqləndi və saytda görünür", {}, options)).toBeOnTheScreen();
    expect(screen.getByText("Elanın təsdiqlənmədi")).toBeOnTheScreen();
    expect(screen.getByText("Elanın təsdiqlənmədi. Səbəb: Maaş yazılmayıb")).toBeOnTheScreen();
  });

  it("leaves no gap where a name is missing", async () => {
    server["GET /me/notifications"] = () => page([{ ...offered, actorName: null, offer: { id: "o", status: "LATER" } }], 1);
    await openApp("/notifications");
    expect(await screen.findByText("Yeni bildirişin var", {}, options)).toBeOnTheScreen();
  });

  it("counts the unread ones, and marks one as read when it is opened", async () => {
    let unread = examples.getNotifications.unreadCount;
    let sent: unknown;
    server["GET /me"] = () => ok({ ...examples.getMe, unreadNotifications: unread });
    server["POST /me/notifications/read"] = ({ body }) => {
      sent = body;
      unread = 1;
      return ok({ unreadCount: 1 });
    };
    await openApp();
    expect(await findButton("Profil. Oxunmamış: 2")).toBeOnTheScreen();
    await press("Bildirişlər. Oxunmamış: 2");
    expect(screen).toHavePathname("/notifications");
    expect(await screen.findByText("Oxunmamış: 2", {}, options)).toBeOnTheScreen();
    await press(/^Yeni\. .*müraciətinə baxdı/);
    await settle();
    expect(sent).toEqual({ ids: [examples.getNotifications.items.find((item) => item.application && !item.read)!.id] });
    expect(screen).toHavePathname("/applications");
    expect(await findButton("Profil. Oxunmamış: 1")).toBeOnTheScreen();
  });

  it("marks all as read, and says when that failed", async () => {
    server["POST /me/notifications/read"] = () => failure(400, "VALIDATION");
    await openApp("/notifications");
    await press("Hamısını oxunmuş et");
    expect(await screen.findByRole("alert", {}, options)).toBeOnTheScreen();
    expect(await findButton(/^Yeni\. .*iş təklif edir/)).toBeOnTheScreen();
    let sent: unknown;
    server["POST /me/notifications/read"] = ({ body }) => {
      sent = body;
      return ok({ unreadCount: 0 });
    };
    await press("Hamısını oxunmuş et");
    await settle();
    expect(sent).toEqual({ all: true });
    expect(screen.queryByText(/^Oxunmamış/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Yeni\. / })).toBeNull();
  });
});

describe("offers", () => {
  const [open, answered] = examples.getOffers.items;
  const name = open!.employer.company?.name ?? open!.employer.name;
  beforeEach(() => startSession(examples.login));

  it("does not load them before their screen is open, since that marks them as seen", async () => {
    await openApp("/profile");
    await findButton(/^İş təklifləri/);
    await settle();
    expect(requests).not.toContain("GET /me/offers");
  });

  it("shows the answers, also with a status it does not know", async () => {
    server["GET /me/offers"] = () =>
      ok({ items: [open, answered, { ...answered, id: "c", status: "EXPIRED", job: null }], nextCursor: null });
    await openApp("/offers");
    expect(await screen.findByText("Cavab gözləyir", {}, options)).toBeOnTheScreen();
    expect(screen.getByText("Statusu saytda yoxla")).toBeOnTheScreen();
    expect(screen.getAllByText(/^Ümumi təklif · /).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Cavab ver: / })).toHaveLength(1);
  });

  it("accepts an offer with a message", async () => {
    let sent: unknown;
    server[`POST /me/offers/${open!.id}/reply`] = ({ body }) => {
      sent = body;
      return ok({ ...open, status: "ACCEPTED", reply: "Razıyam", isNew: false, respondedAt: open!.createdAt });
    };
    await openApp("/offers");
    await press(`Cavab ver: ${name}`);
    await screen.findByLabelText("Cavabın (istəyə bağlı)", {}, options);
    await type("Cavabın (istəyə bağlı)", "Razıyam");
    await press("Qəbul et");
    await settle();
    expect(sent).toEqual({ decision: "ACCEPTED", reply: "Razıyam" });
    expect(screen).toHavePathname("/offers");
    expect(screen.getByText("Razıyam")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Cavab ver: / })).toBeNull();
  });

  it("explains an offer that was closed meanwhile", async () => {
    server[`POST /me/offers/${open!.id}/reply`] = () => failure(409, "CONFLICT", { form: "offerClosed" });
    await openApp(`/offers/${open!.id}`);
    await press("İmtina et");
    expect(await screen.findByText(/^Bu təklif artıq bağlıdır: /, {}, options)).toBeOnTheScreen();
    await cleanup();
    await openApp("/offers/unknown");
    expect(await findHeading("Bu təklif artıq bağlıdır")).toBeOnTheScreen();
  });
});

describe("cancelling an accepted offer", () => {
  const offer = { ...examples.replyToOffer, canCancel: true };
  const name = offer.employer.company?.name ?? offer.employer.name;

  it("asks first, then shows that it was called off, and leads to the conversation until then", async () => {
    await startSession(examples.login);
    server["GET /me/offers"] = () => ok({ items: [offer], nextCursor: null });
    server[`POST /me/offers/${offer.id}/cancel`] = () => ok(examples.cancelOffer);
    await openApp("/offers");
    expect(await findButton(`Mesaj yaz: ${name}`)).toBeOnTheScreen();
    await press(`Razılaşmanı ləğv et: ${name}`);
    expect(requests).not.toContain(`POST /me/offers/${offer.id}/cancel`);
    await press("Bəli, ləğv et");
    expect(await screen.findByText("Ləğv edilib", {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^(Razılaşmanı ləğv et|Mesaj yaz)/ })).toBeNull();
  });
});

describe("messages", () => {
  const chat = examples.getChat;
  const id = chat.partner.id;
  const path = `/me/chats/${id}`;
  let read: unknown[];

  beforeEach(async () => {
    read = [];
    await startSession(examples.login);
    server[`GET ${path}`] = () => ok(chat);
    server[`POST ${path}/read`] = ({ body }) => {
      read.push(body);
      return { status: 204 };
    };
  });

  it("lists the conversations and opens one, which marks it as read", async () => {
    await openApp("/chats");
    expect(await findButton(/^Bərəkət Market\. .*Hələ mesaj yazılmayıb/)).toBeOnTheScreen();
    await press(new RegExp(`^${chat.partner.name}\\. Oxunmamış: 1`));
    expect(await screen.findByText("Salam! Bəli, gələrəm. Alət gətirim?", {}, options)).toBeOnTheScreen();
    expect(heading(chat.partner.name)).toBeOnTheScreen();
    await settle();
    expect(read).toEqual([{ seq: 3 }]);
  });

  it("sends a message, which then comes with the others", async () => {
    const sent: { text: string; clientKey: string }[] = [];
    server[`POST ${path}/messages`] = ({ body }) => {
      sent.push(body as (typeof sent)[number]);
      return { status: 201, body: { seq: 4 } };
    };
    await openApp(`/chats/${id}`);
    await screen.findByLabelText("Mesajın", {}, options);
    server[`GET ${path}`] = () =>
      ok({ ...chat, lastSeq: 4, messages: [{ seq: 4, mine: true, text: sent[0]!.text, createdAt: new Date().toISOString(), clientKey: sent[0]!.clientKey }] });
    await type("Mesajın", "  Sabah gələcəm  ");
    await press("Göndər");
    await settle();
    expect(sent).toEqual([{ text: "Sabah gələcəm", clientKey: expect.stringMatching(/^[\w-]{8,64}$/) }]);
    expect(screen.getAllByText("Sabah gələcəm")).toHaveLength(1);
    expect(screen.queryByText("Göndərilir…")).toBeNull();
    expect(screen.getByText("Salam! Bəli, gələrəm. Alət gətirim?")).toBeOnTheScreen();
    expect(screen.getByLabelText("Mesajın")).toHaveDisplayValue("");
    expect(requests.filter((request) => request.startsWith(`GET ${path}`)).at(-1)).toContain("after=3");
  });

  it("keeps a message that failed, and sends it again under the same key", async () => {
    const keys: string[] = [];
    server[`POST ${path}/messages`] = ({ body }) => {
      keys.push((body as { clientKey: string }).clientKey);
      return keys.length === 1 ? failure(500, "INTERNAL") : { status: 201, body: { seq: 4 } };
    };
    await openApp(`/chats/${id}`);
    await screen.findByLabelText("Mesajın", {}, options);
    await type("Mesajın", "Salam");
    await press("Göndər");
    await press("Yenidən göndər");
    await settle();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(screen.queryByRole("button", { name: "Yenidən göndər" })).toBeNull();
  });

  it("asks for new messages by itself while it is open", async () => {
    await openApp(`/chats/${id}`);
    await screen.findByLabelText("Mesajın", {}, options);
    await fireEvent(screen.getByTestId("messages"), "touchStart");
    server[`GET ${path}`] = () =>
      ok({ ...chat, lastSeq: 4, messages: [{ seq: 4, mine: false, text: "Gözləyirəm", createdAt: new Date().toISOString(), clientKey: null }] });
    await act(async () => void (await jest.advanceTimersByTimeAsync(13_000)));
    expect(screen.getByText("Gözləyirəm")).toBeOnTheScreen();
    expect(read.at(-1)).toEqual({ seq: 4 });
  });

  it("loads earlier messages", async () => {
    server[`GET ${path}`] = () => ok({ ...chat, messages: chat.messages.slice(1) });
    await openApp(`/chats/${id}`);
    await findButton("Əvvəlki mesajlar");
    server[`GET ${path}`] = () => ok({ ...chat, messages: chat.messages.slice(0, 1) });
    await press("Əvvəlki mesajlar");
    expect(await screen.findByText(chat.messages[0]!.text!, {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Əvvəlki mesajlar" })).toBeNull();
  });

  it("closes the field when nobody can write any more, and explains a conversation that does not exist", async () => {
    server[`GET ${path}`] = () => ok({ ...chat, partner: { ...chat.partner, active: false } });
    await openApp(`/chats/${id}`);
    expect(await screen.findByText("Bu istifadəçiyə hazırda mesaj göndərmək olmur.", {}, options)).toBeOnTheScreen();
    expect(screen.queryByLabelText("Mesajın")).toBeNull();
    await cleanup();
    server["GET /me/chats/stranger"] = () => failure(404, "NOT_FOUND");
    await openApp("/chats/stranger");
    expect(await findHeading("Yazışma tapılmadı")).toBeOnTheScreen();
  });

  it("reports the other person with the conversation", async () => {
    let sent: unknown;
    server[`POST ${path}/report`] = ({ body }) => {
      sent = body;
      return { status: 204 };
    };
    await openApp(`/chats/${id}`);
    await press(`Şikayət et: ${chat.partner.name}`);
    expect(await screen.findByText(/^Bu şəxsin sənə yazdığı son 20 mesaj/, {}, options)).toBeOnTheScreen();
    await press("Spam və ya reklam");
    await press("Şikayəti göndər");
    await settle();
    expect(sent).toMatchObject({ reason: "SPAM" });
  });

  it("is reached from an accepted application", async () => {
    await openApp("/applications");
    const accepted = examples.getMyApplications.items.find(({ work }) => work)!;
    server[`GET /me/chats/${accepted.work!.employerId}`] = () => ok(chat);
    await press(`Mesaj yaz: ${accepted.job.company.name}`);
    expect(screen).toHavePathname(`/chats/${accepted.work!.employerId}`);
  });
});

describe("the user's work", () => {
  const [item] = examples.getWork.items;
  beforeEach(() => startSession(examples.login));

  it("shows when and where, the contact and the agreements, and the past work", async () => {
    server["GET /me/work"] = () => ok(examples.getWork);
    await openApp("/work");
    expect(await findHeading(item!.job.title)).toBeOnTheScreen();
    expect(screen.getByText("Nizami küçəsi 5, Car")).toBeOnTheScreen();
    expect(button("Zəng et: +994500000001")).toBeOnTheScreen();
    expect(heading("Elansız razılaşmalar")).toBeOnTheScreen();
    expect(button("Cari (1)")).toBeSelected();
    const past = { ...item!, completed: true, contact: null, address: null, canReview: true };
    server["GET /me/work"] = () => ok({ ...examples.getWork, items: [past], agreements: [] });
    await press("Keçmiş (1)");
    await cleanup();
    await openApp("/work");
    await press("Keçmiş (1)");
    expect(await screen.findByText("İş tamamlanıb", {}, options)).toBeOnTheScreen();
    expect(screen.queryByText(/994/)).toBeNull();
    expect(screen.queryByRole("header", { name: "Elansız razılaşmalar" })).toBeNull();
    await press(/^Rəy yaz: /);
    expect(screen).toHavePathname("/reviews/write");
  });

  it("says when there is none", async () => {
    server["GET /me/work"] = () => ok({ items: [], nextCursor: null, currentCount: 0, pastCount: 0, agreements: [] });
    await openApp("/work");
    expect(await findHeading("Hazırda işin yoxdur")).toBeOnTheScreen();
  });

  it("needs a login", async () => {
    await clearSession();
    await openApp("/work");
    expect(await findHeading("Əvvəlcə daxil ol")).toBeOnTheScreen();
  });
});

describe("alerts for new jobs", () => {
  beforeEach(() => startSession(examples.login));

  it("turns one on for what was searched, and another off", async () => {
    let sent: unknown;
    let items = [...examples.getJobAlerts.items];
    server["GET /me/job-alerts"] = () => ok({ items, max: 5 });
    server["POST /me/job-alerts"] = ({ body }) => {
      sent = body;
      const alert = { id: "new", ...(body as { district: string; category: string }) };
      items = [alert, ...items];
      return { status: 201, body: alert };
    };
    server[`DELETE /me/job-alerts/${items[0]!.id}`] = () => {
      items = items.slice(0, 1);
      return { status: 204 };
    };
    await openApp("/search?districts=qax&categories=sales");
    await press("Belə elanlardan xəbərim olsun");
    expect(screen).toHavePathname("/alerts");
    await press("Bildirişi yandır");
    expect(await screen.findByText("Qax · Satış", {}, options)).toBeOnTheScreen();
    expect(sent).toEqual({ district: "qax", category: "sales" });
    await press("Sil: Zaqatala · Xidmət");
    await settle();
    expect(screen.queryByText("Zaqatala · Xidmət")).toBeNull();
    expect(screen.getByText("Qax · Satış")).toBeOnTheScreen();
  });

  it("says when there can be no more", async () => {
    server["GET /me/job-alerts"] = () => ok({ items: examples.getJobAlerts.items, max: 1 });
    await openApp("/alerts");
    expect(await screen.findByText(/^Ən çox 1 bildiriş ola bilər/, {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Bildirişi yandır" })).toBeNull();
  });

  it("opens the job from its notification", async () => {
    const [first] = examples.getNotifications.items;
    const job = { ...examples.getMyApplications.items[0]!.job, id: "cmjob000000satis00001" };
    server["GET /me/notifications"] = () =>
      ok({ items: [{ ...first!, type: "NEW_JOB", actorName: null, offer: null, application: null, job, read: true }], nextCursor: null, unreadCount: 0 });
    await openApp("/notifications");
    await press(/^Sənin üçün yeni elan var/);
    expect(screen).toHavePathname("/job/cmjob000000satis00001");
  });
});

describe("codes from WhatsApp", () => {
  const whatsapp = examples.getConfig.whatsapp!;

  it("confirms the number with a code", async () => {
    const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await startSession(examples.login);
    let sent: unknown;
    server["POST /me/phone/confirm"] = ({ body }) => {
      sent = body;
      return sent && (body as { code: string }).code === "123 456" ? ok(examples.confirmPhone) : failure(400, "VALIDATION", { code: "codeWrong" });
    };
    await openApp("/profile");
    await press("Nömrəni təsdiqlə");
    expect(screen).toHavePathname("/confirm-phone");
    await press("WhatsApp-ı aç");
    expect(openUrl).toHaveBeenLastCalledWith(
      `https://wa.me/${whatsapp.number.slice(1)}?text=${encodeURIComponent(whatsapp.messages.az)}`,
    );
    await type("Kod", "12");
    await press("Nömrəni təsdiqlə");
    expect(await screen.findByText("Kod 6 rəqəmdən ibarətdir.", {}, options)).toBeOnTheScreen();
    expect(sent).toBeUndefined();
    await type("Kod", "654321");
    await press("Nömrəni təsdiqlə");
    expect(await screen.findByText(/^Kod və ya nömrə səhvdir/, {}, options)).toBeOnTheScreen();
    await type("Kod", "123 456");
    await press("Nömrəni təsdiqlə");
    expect(await findHeading("+994501110001 təsdiqlənib.")).toBeOnTheScreen();
  });

  it("offers nothing while there are no codes", async () => {
    await startSession(examples.login);
    server["GET /config"] = () => ok({ ...examples.getConfig, whatsapp: null });
    await openApp("/profile");
    await findButton(/^Mesajlar/);
    await settle();
    expect(screen.queryByRole("button", { name: "Nömrəni təsdiqlə" })).toBeNull();
    await cleanup();
    await openApp("/forgot-password");
    await settle();
    expect(screen.queryByRole("button", { name: "WhatsApp ilə yenilə" })).toBeNull();
  });

  it("sets a new password", async () => {
    let sent: unknown;
    server["POST /auth/password-reset/code"] = ({ body }) => {
      sent = body;
      return { status: 204 };
    };
    await openApp("/login");
    await press("Şifrəni unutmusan?");
    await press("WhatsApp ilə yenilə");
    await screen.findByLabelText("Hesabındakı WhatsApp nömrəsi", {}, options);
    await type("Hesabındakı WhatsApp nömrəsi", "050 111 00 01");
    await type("Kod", "123456");
    await type("Yeni şifrə", "example-pass-1");
    await press("Şifrəni yenilə");
    expect(await findHeading("Şifrən yeniləndi")).toBeOnTheScreen();
    expect(sent).toEqual({ phone: "050 111 00 01", code: "123456", newPassword: "example-pass-1" });
    await press("Daxil ol");
    expect(screen).toHavePathname("/login");
  });

  it("changes the WhatsApp number with the password, and shows or hides it without", async () => {
    await startSession(examples.login);
    const sent: unknown[] = [];
    server["PUT /me/whatsapp"] = ({ body }) => {
      sent.push(body);
      return ok(examples.setWhatsapp);
    };
    await openApp("/whatsapp");
    expect(await screen.findByText("+994501110001 hələ təsdiqlənməyib.", {}, options)).toBeOnTheScreen();
    expect(screen.queryByLabelText("Hazırkı şifrən")).toBeNull();
    await type("WhatsApp nömrən", "+90 532 123 45 67");
    await press("Yadda saxla");
    expect(await screen.findByText(/hazırkı şifrəni yaz/, {}, options)).toBeOnTheScreen();
    await type("Hazırkı şifrən", "example-pass-1");
    await press("Yadda saxla");
    await settle();
    expect(sent).toEqual([{ number: "+90 532 123 45 67", shown: true, currentPassword: "example-pass-1" }]);
    await cleanup();
    await openApp("/whatsapp");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Profilimdə hamıya göstər" }, options));
    await press("Yadda saxla");
    await settle();
    expect(sent[1]).toEqual({ number: null, shown: false });
  });
});

describe("companies", () => {
  const company = examples.getCompany;

  it("lists them and opens one with its jobs", async () => {
    server[`GET /companies/${company.id}`] = () => ok(company);
    await openApp("/companies");
    await press(new RegExp(`^${company.name}\\. `));
    expect(await findHeading(company.name)).toBeOnTheScreen();
    await settle();
    expect(requests.some((request) => request.startsWith("GET /jobs?") && request.includes(`companyId=${company.id}`))).toBe(true);
    expect(screen.getByText(company.address!)).toBeOnTheScreen();
    expect(button("Instagram: @dag.restorani")).toBeOnTheScreen();
  });

  it("is reached from the job, which can be shared", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    const job = getSampleJob("cmjob000000satis00001")!;
    server[`GET /companies/${job.company.id}`] = () => failure(404, "NOT_FOUND");
    await openApp(`/job/${job.id}`);
    await press("Elanı paylaş");
    expect(share.mock.calls[0]![0]).toEqual({ message: job.title, url: `https://baito.work/az/jobs/${job.id}` });
    await press(`İşəgötürənin səhifəsi: ${job.company.name}`);
    expect(await findHeading("Şirkət tapılmadı")).toBeOnTheScreen();
  });
});

describe("reviews", () => {
  const [pending] = examples.getMyReviews.pending;
  const [received] = examples.getMyReviews.received;
  const [written] = examples.getMyReviews.written;
  beforeEach(() => startSession(examples.login));

  it("shows what was received and written", async () => {
    await openApp("/reviews");
    expect(await screen.findByText(received!.comment, {}, options)).toBeOnTheScreen();
    expect(screen.getByText(written!.comment)).toBeOnTheScreen();
    expect(screen.getAllByLabelText(`5 ulduzdan ${received!.rating}`).length).toBeGreaterThan(0);
  });

  it("writes a review, after saying what is missing", async () => {
    let sent: unknown;
    let done = false;
    server["GET /me/reviews"] = () => ok({ ...examples.getMyReviews, pending: done ? [] : [pending] });
    server["POST /reviews"] = ({ body }) => {
      sent = body;
      done = true;
      return { status: 201, body: examples.createReview };
    };
    await openApp("/reviews");
    await press(/^Rəy yaz: /);
    await press("Rəyi göndər");
    expect(await screen.findByText("Ulduz sayını seç (1–5).", {}, options)).toBeOnTheScreen();
    expect(screen.getByText("Şərh yaz (ən azı 5 simvol).")).toBeOnTheScreen();
    expect(sent).toBeUndefined();
    await fireEvent.press(screen.getByRole("radio", { name: "5 ulduzdan 4" }));
    await type("Şərh", "Hər şey yaxşı keçdi");
    await press("Rəyi göndər");
    await settle();
    expect(sent).toEqual({ jobId: pending!.job.id, subjectId: pending!.subject.id, rating: 4, comment: "Hər şey yaxşı keçdi" });
    expect(screen).toHavePathname("/reviews");
    expect(await screen.findByText(/^Hazırda yazılacaq rəy yoxdur/, {}, options)).toBeOnTheScreen();
  });

  it("explains a review that was already written", async () => {
    server["POST /reviews"] = () => failure(409, "CONFLICT", { form: "alreadyReviewed" });
    await openApp("/reviews");
    await press(/^Rəy yaz: /);
    await fireEvent.press(await screen.findByRole("radio", { name: "5 ulduzdan 1" }, options));
    await type("Şərh", "Uzun və faydalı");
    await press("Rəyi göndər");
    expect(await screen.findByText("Bu iş üzrə bu istifadəçiyə artıq rəy yazmısan.", {}, options)).toBeOnTheScreen();
  });
});

describe("reporting", () => {
  const job = "cmjob00000ofisiant003";

  it("asks for a login first, then sends the reason", async () => {
    let sent: unknown;
    server["POST /auth/login"] = () => ok(examples.login);
    server["POST /reports"] = ({ body }) => {
      sent = body;
      return { status: 204 };
    };
    await openApp(`/job/${job}`);
    await press(/^Şikayət et: /);
    expect(screen).toHavePathname("/login");
    await logIn();
    expect(await findHeading("Elandan şikayət")).toBeOnTheScreen();
    expect(screen.getByText(/^Şikayəti yalnız saytın adminləri görür/)).toBeOnTheScreen();
    await press("Şikayəti göndər");
    expect(await screen.findByText("Səbəbi seç.", {}, options)).toBeOnTheScreen();
    expect(sent).toBeUndefined();
    await fireEvent.press(screen.getByText("Dələduzluq"));
    await type("Ətraflı (istəyə bağlı)", "Əvvəlcədən pul istəyir");
    await press("Şikayəti göndər");
    expect(await findHeading("Şikayətin göndərildi")).toBeOnTheScreen();
    expect(sent).toEqual({ targetType: "JOB", targetId: job, reason: "SCAM", details: "Əvvəlcədən pul istəyir" });
    await press("Hazırdır");
    expect(screen).toHavePathname(`/job/${job}`);
  });

  it("explains what cannot be reported", async () => {
    await startSession(examples.login);
    server["POST /reports"] = () => failure(404, "NOT_FOUND");
    await openApp("/report?targetType=REVIEW&targetId=gone");
    await fireEvent.press(await screen.findByText("Başqa səbəb", {}, options));
    await press("Şikayəti göndər");
    expect(await screen.findByText("Bu məzmun artıq mövcud deyil.", {}, options)).toBeOnTheScreen();
    server["POST /reports"] = () => failure(422, "VALIDATION", { targetId: "invalid" });
    await press("Şikayəti göndər");
    expect(await screen.findByText("Öz məzmunundan şikayət edə bilməzsən.", {}, options)).toBeOnTheScreen();
    await cleanup();
    await openApp("/report?targetType=NOTHING&targetId=x");
    expect(await findHeading("Səhifə tapılmadı")).toBeOnTheScreen();
  });
});

describe("deleting the account", () => {
  it("needs the password and a confirmation, then leaves nothing on the phone", async () => {
    await startSession(examples.login);
    recentSearches.set(["kassir"]);
    savedArea.set({ district: "qax", locationId: null } as never);
    let sent: unknown;
    server["DELETE /me"] = () => failure(422, "VALIDATION", { password: "currentPasswordWrong" });
    await openApp("/profile");
    await press("Hesabı sil");
    expect(await screen.findByText(/^Hesabın birdəfəlik silinəcək/, {}, options)).toBeOnTheScreen();
    await press("Hesabı birdəfəlik sil");
    expect(await screen.findByText("Davam etmək üçün bunu təsdiqlə.", {}, options)).toBeOnTheScreen();
    expect(requests).not.toContain("DELETE /me");
    await fireEvent.press(screen.getByRole("checkbox"));
    await type("Hazırkı şifrən", "example-1234");
    await press("Hesabı birdəfəlik sil");
    expect(await screen.findByText("Şifrə yanlışdır.", {}, options)).toBeOnTheScreen();
    expect(recentSearches.get()).toEqual(["kassir"]);

    server["DELETE /me"] = ({ body }) => {
      sent = body;
      return { status: 204 };
    };
    await press("Hesabı birdəfəlik sil");
    expect(await findHeading("Hesabın silindi")).toBeOnTheScreen();
    expect(sent).toEqual({ confirm: true, password: "example-1234" });
    await settle();
    expect(recentSearches.get()).toEqual([]);
    expect(savedArea.get()).toBeNull();
    expect(getUserPosition()).toBeNull();
    // What is left says nothing about the person
    const { "baito.config": _config, ...kept } = Object.fromEntries(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()));
    expect(kept).toEqual({ "baito.installed": "1", "baito.area": "null", "baito.language": "null", "baito.recentSearches": "[]" });
    await press("İşlərə bax");
    expect(screen).toHavePathname("/");
    await press("Profil");
    expect(await findHeading("Hesabına daxil ol")).toBeOnTheScreen();
  });
});

describe("push messages", () => {
  const push = jest.mocked(Notifications);
  const token = "ExponentPushToken[test]";
  let sent: unknown[] = [];
  const permission = (value: "ask" | "refused" | "granted") =>
    ({ granted: value === "granted", canAskAgain: value === "ask" }) as Notifications.NotificationPermissionsStatus;
  const tapped = (data: unknown) =>
    ({ notification: { request: { identifier: JSON.stringify(data), content: { data } } } }) as Notifications.NotificationResponse;

  beforeEach(async () => {
    // As if the app had just been started
    await leavePush();
    jest.clearAllMocks();
    sent = [];
    pushPermission.set("unknown");
    push.getPermissionsAsync.mockResolvedValue(permission("ask"));
    push.requestPermissionsAsync.mockResolvedValue(permission("granted"));
    push.getExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: token });
    push.getLastNotificationResponse.mockReturnValue(null);
    server["PUT /me/push-token"] = ({ body }) => {
      sent.push(body);
      return { status: 204 };
    };
    await startSession(examples.login);
  });
  afterEach(() => delete Constants.expoConfig?.extra);

  const turnOn = () => void (Constants.expoConfig!.extra = { eas: { projectId: "test-project" } });

  it("does and asks nothing without a project id", async () => {
    await openApp("/notifications");
    await findButton(/iş təklif edir/);
    await settle();
    expect(screen.queryByRole("button", { name: "Bildirişləri aç" })).toBeNull();
    expect(push.getPermissionsAsync).not.toHaveBeenCalled();
    expect(push.setNotificationHandler).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it("says why before the phone asks, then sends the token", async () => {
    turnOn();
    await openApp("/notifications");
    await findButton("Bildirişləri aç");
    expect(push.requestPermissionsAsync).not.toHaveBeenCalled();
    push.getPermissionsAsync.mockResolvedValue(permission("granted"));
    await press("Bildirişləri aç");
    await settle();
    expect(push.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([{ token, platform: "IOS", locale: "az" }]);
    expect(screen.queryByRole("button", { name: "Bildirişləri aç" })).toBeNull();
  });

  it("leads to the phone's settings after a refusal", async () => {
    turnOn();
    push.getPermissionsAsync.mockResolvedValue(permission("refused"));
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    await openApp("/notifications");
    expect(await screen.findByText("Bildirişlər söndürülüb", {}, options)).toBeOnTheScreen();
    await press("Ayarları aç");
    expect(openSettings).toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it("sends a new token, but not the same one twice, and gives it up at logout", async () => {
    turnOn();
    push.getPermissionsAsync.mockResolvedValue(permission("granted"));
    await openApp("/profile");
    await settle();
    expect(sent).toHaveLength(1);
    const changed = push.addPushTokenListener.mock.calls.at(-1)![0];
    await act(async () => changed({ type: "ios", data: "x" }));
    await settle();
    expect(sent).toHaveLength(1);
    push.getExpoPushTokenAsync.mockResolvedValue({ type: "expo", data: "ExponentPushToken[new]" });
    await act(async () => changed({ type: "ios", data: "y" }));
    await settle();
    expect(sent.at(-1)).toEqual({ token: "ExponentPushToken[new]", platform: "IOS", locale: "az" });

    await press("Çıxış");
    await fireEvent.press(screen.getAllByRole("button", { name: "Çıxış" }).at(-1)!);
    await settle();
    expect(push.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(push.dismissAllNotificationsAsync).toHaveBeenCalledTimes(1);
    await act(() => startSession(examples.login));
    await settle();
    expect(sent).toHaveLength(3);
  });

  it.each([
    [{ notificationId: "n1", type: "NEW_OFFER", offerId: "o1" }, "/offers"],
    [{ notificationId: "n1", type: "APPLICATION_STATUS", applicationId: "a1", jobId: "j1" }, "/applications"],
    [{ notificationId: "n1", type: "SOMETHING_NEW" }, "/notifications"],
    [undefined, "/notifications"],
  ])("opens the right screen when %p is tapped", async (data, path) => {
    turnOn();
    let read: unknown;
    server["POST /me/notifications/read"] = ({ body }) => {
      read = body;
      return ok({ unreadCount: 0 });
    };
    await openApp("/search");
    await settle();
    const tap = push.addNotificationResponseReceivedListener.mock.calls.at(-1)![0];
    await act(async () => tap(tapped(data)));
    await settle();
    expect(screen).toHavePathname(path);
    expect(read).toEqual(data && { ids: ["n1"] });
  });

  it.each([
    ["NEW_OFFER", "/offers"],
    ["APPLICATION_STATUS", "/applications"],
  ])("opens the screen of the message that started the app: %s", async (messageType, path) => {
    turnOn();
    let read: unknown;
    server["POST /me/notifications/read"] = ({ body }) => {
      read = body;
      return ok({ unreadCount: 0 });
    };
    push.getLastNotificationResponse.mockReturnValue(tapped({ notificationId: "n1", type: messageType }));
    await openApp();
    await settle();
    expect(screen).toHavePathname(path);
    expect(read).toEqual({ ids: ["n1"] });
    expect(push.clearLastNotificationResponse).toHaveBeenCalled();
  });
});
