import { examples } from "@baito/contracts/examples";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { onlineManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen } from "@testing-library/react-native";
import * as Localization from "expo-localization";
import * as Location from "expo-location";
import * as Network from "expo-network";
import { renderRouter } from "expo-router/testing-library";

import { resetUpdateRequired } from "@/api/update-required";
import { clearSession, restartSession, startSession } from "@/auth/session";
import { chosenLanguage } from "@/i18n";
import { savedArea } from "@/jobs/area";
import { savedConfig } from "@/jobs/queries";
import { recentSearches } from "@/jobs/recent-searches";
import { forgetPosition } from "@/location/position";
import { visitorSide } from "@/auth/side";
import { getSampleJob, getSamplePage } from "@/test/sample-jobs";

type Answer = { status: number; body?: unknown };
type Server = Record<string, (request: { body: unknown; headers: Record<string, string> }) => Answer>;

export const ok = (body: unknown): Answer => ({ status: 200, body });
export const failure = (status: number, code: string, fields?: Record<string, string>): Answer => ({
  status,
  body: { error: { code, fields, requestId: "test-request" } },
});
const listFields = ["types", "categories", "districts"];

/** What a test changes about the server's answers, by "METHOD /path" */
export const server: Server = {};
/** Back to the usual answers */
export function clearServer() {
  for (const request of Object.keys(server)) delete server[request];
}
export const requests: string[] = [];
/** The X-Position header of every request that had one, by "METHOD /path" */
export const positions: Record<string, string> = {};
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
  if (request === "GET /me/jobs") return ok(examples.getOwnJobs);
  if (request === "GET /me/received-applications") return ok(examples.getReceivedApplications);
  if (request === "GET /me/sent-offers") return ok(examples.getSentOffers);
  if (request === "GET /me/hires") return ok(examples.getHires);
  if (request === "GET /me/company") return ok(examples.getMyCompany);
  if (request === "GET /workers") return ok(examples.getWorkers);
  if (request === "GET /workers/map") return ok(examples.getWorkersMap);
  throw new Error(`Unexpected request: ${request}`);
}

export const setPhoneLanguage = (languageCode: string) =>
  jest.mocked(Localization.getLocales).mockReturnValue([{ languageCode } as Localization.Locale]);
export function setNetwork(type: "NONE" | "WIFI") {
  offline = type === "NONE";
  jest.mocked(Network.getNetworkStateAsync).mockResolvedValue({ type } as Network.NetworkState);
}

/** What the phone says about its position, and what the user answers when it asks */
export function setLocation(state: "ask" | "refused" | "granted", answer: "refused" | "granted" = "refused") {
  const permission = (value: string) => ({ granted: value === "granted", canAskAgain: value === "ask" }) as Location.LocationPermissionResponse;
  const place = { coords: { latitude: 41.634812, longitude: 46.643391 } } as Location.LocationObject;
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission(state));
  jest.mocked(Location.requestForegroundPermissionsAsync).mockReset().mockResolvedValue(permission(answer));
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(place);
}

export async function openApp(initialUrl = "/") {
  await renderRouter("./src/app", { initialUrl });
  // Saved data is read before the first screen
  await act(async () => undefined);
}

export const options = { timeout: 5000 };
export const button = (name: string | RegExp) => screen.getByRole("button", { name });
export const findButton = (name: string | RegExp) => screen.findByRole("button", { name }, options);
export const heading = (name: string) => screen.getByRole("header", { name });
export const findHeading = (name: string) => screen.findByRole("header", { name }, options);
export const press = async (name: string | RegExp) => fireEvent.press(await findButton(name));
/** Lets answers that are on their way arrive. The time is not real: expo-router's test helper sees to that */
export const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(50)));
export const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

export async function logIn() {
  await type("Email və ya telefon", "ali@example.com");
  await type("Şifrə", "wrong-or-right-1");
  await press("Daxil ol");
}

/** An employer who is logged in, for the tests of their screens */
export const startEmployerSession = () => startSession({ ...examples.login, user: { ...examples.login.user, role: "EMPLOYER" } });

/** Called once in each test file that opens the whole app */
export function setUpApp() {
  jest.setTimeout(20_000);

  beforeEach(async () => {
    clearServer();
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
    visitorSide.set(null);
    recentSearches.set([]);
    restartSession();
  });

  afterEach(cleanup);
}
