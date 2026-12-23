import { examples } from "@baito/contracts/examples";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { onlineManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen } from "@testing-library/react-native";
import * as Localization from "expo-localization";
import * as Network from "expo-network";
import { renderRouter } from "expo-router/testing-library";
import { Linking } from "react-native";

import { ApiError } from "@/api/errors";
import { resetUpdateRequired } from "@/api/update-required";
import { clearSession, restartSession, startSession } from "@/auth/session";
import { createMock } from "@/dev/mock-jobs";
import { savedArea } from "@/jobs/area";
import { savedConfig } from "@/jobs/queries";
import { recentSearches } from "@/jobs/recent-searches";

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
const sampleJobs = createMock("on")!;

async function answerJobs(url: URL): Promise<Answer> {
  const id = /^\/api\/v1\/jobs\/([^/]+)$/.exec(url.pathname)?.[1];
  const query = Object.fromEntries(
    [...url.searchParams].map(([name, value]) => [name, listFields.includes(name) ? value.split(",") : /^\d+$/.test(value) ? Number(value) : value]),
  );
  try {
    return ok(await sampleJobs(id ? "getJob" : "getJobs", id ? { id } : {}, query));
  } catch (error) {
    if (error instanceof ApiError) return failure(404, error.code);
    throw error;
  }
}

async function answer(address: string, init: RequestInit): Promise<Answer> {
  const url = new URL(address, "http://localhost");
  const request = `${init.method} ${url.pathname.replace("/api/v1", "")}`;
  requests.push(request + url.search);
  const prepared = server[request];
  if (prepared) {
    return prepared({ body: init.body ? JSON.parse(init.body as string) : null, headers: init.headers as Record<string, string> });
  }
  if (request === "GET /config") return ok(examples.getConfig);
  if (request === "GET /jobs" || request.startsWith("GET /jobs/")) return answerJobs(url);
  if (request === "GET /me/sessions") return ok(examples.getSessions);
  if (request === "POST /auth/logout") return { status: 204 };
  throw new Error(`Unexpected request: ${request}`);
}

const setPhoneLanguage = (languageCode: string) =>
  jest.mocked(Localization.getLocales).mockReturnValue([{ languageCode } as Localization.Locale]);
const setNetwork = (type: "NONE" | "WIFI") =>
  jest.mocked(Network.getNetworkStateAsync).mockResolvedValue({ type } as Network.NetworkState);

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
  globalThis.fetch = (async (url: string, init: RequestInit) => {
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
  recentSearches.set([]);
  restartSession();
});

afterEach(cleanup);

describe("without an account", () => {
  it.each([
    ["Xəritə", "/map", "Xəritə növbəti yeniləmədə"],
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
    expect(button("Müraciət et")).toBeDisabled();
    await press("Geri");
    expect(screen).toHavePathname("/");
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
    await openApp("/job/cmjob00000ofisiant003");
    await press("Seçilmişlərə əlavə et");
    expect(screen).toHavePathname("/login");
    await logIn();
    expect(await findButton("Seçilmişlərdən çıxar")).toBeOnTheScreen();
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

  it.each(["EMPLOYER", "ADMIN"] as const)("sends an account of the role %s to the website, and keeps no login", async (role) => {
    const used: (string | undefined)[] = [];
    server["POST /auth/login"] = () => ok({ ...examples.login, user: { ...examples.login.user, role } });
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
    expect(openUrl).toHaveBeenCalledWith("https://baito.az/az/login");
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

describe("with an account", () => {
  beforeEach(() => startSession(examples.login));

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
