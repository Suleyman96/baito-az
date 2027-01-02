import { examples } from "@baito/contracts/examples";
import { fireEvent, screen } from "@testing-library/react-native";
import * as FileSystem from "expo-file-system";
import { Linking } from "react-native";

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
  settle,
  setUpApp,
  startEmployerSession,
} from "@/test/app";

jest.mock("expo-file-system", () => {
  const phone = {
    downloadFileAsync: jest.fn(),
    canPreview: jest.fn(),
    preview: jest.fn(),
    pickDirectoryAsync: jest.fn(),
    write: jest.fn(),
    deleteFolder: jest.fn(),
  };
  class File {
    static downloadFileAsync = phone.downloadFileAsync;
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((part) => (typeof part === "string" ? part : part.uri)).join("/");
    }
    canPreview = phone.canPreview;
    preview = phone.preview;
    bytes = async () => new Uint8Array([1, 2]);
  }
  class Directory extends File {
    static pickDirectoryAsync = phone.pickDirectoryAsync;
    create() {}
    delete() {
      phone.deleteFolder(this.uri);
    }
  }
  return { File, Directory, Paths: { cache: { uri: "file:///cache" } }, UploadType: { BINARY_CONTENT: 0 }, phone };
});
const { phone } = FileSystem as unknown as {
  phone: Record<
    "downloadFileAsync" | "canPreview" | "preview" | "pickDirectoryAsync" | "write" | "deleteFolder",
    jest.Mock
  >;
};

setUpApp();

const employer = { ...examples.getMe, role: "EMPLOYER", newApplications: 1 };
const received = examples.getReceivedApplication;
const detail = `/me/received-applications/${received.id}`;
const open = () => openApp(`/received/${received.id}`);
const [hired] = examples.getHires.items;
if (!hired) throw new Error("The example has a hired worker");
const openPart = async (name: string) => fireEvent.press(await screen.findByRole("tab", { name }, options));
const asked = (request: string) => requests.filter((each) => each === request).length;

beforeEach(async () => {
  server["GET /me"] = () => ok(employer);
  server[`GET ${detail}`] = () => ok(received);
  for (const mock of Object.values(phone)) mock.mockReset();
  phone.downloadFileAsync.mockImplementation(async (_url, file) => file);
  phone.canPreview.mockResolvedValue(true);
  await startEmployerSession();
});

describe("received applications", () => {
  it("are listed with what is new, and open one", async () => {
    server["GET /me/received-applications"] = () =>
      ok({
        ...examples.getReceivedApplications,
        items: [
          ...examples.getReceivedApplications.items,
          {
            ...received,
            id: "other",
            isNew: false,
            hasResume: false,
            status: "ON_HOLD",
            applicant: { ...received.applicant, name: "Nigar Əliyeva" },
          },
        ],
      });
    await openApp("/hiring");
    expect(await screen.findByRole("tab", { name: "Müraciətlər. Yeni: 1" }, options)).toBeSelected();
    expect(await screen.findByText("Cavab gözləyir", {}, options)).toBeOnTheScreen();
    // A status that this version does not know
    expect(screen.getByText("Statusu saytda yoxla")).toBeOnTheScreen();
    expect(requests).not.toContain(`GET ${detail}`);
    await press(/^Yeni\. Əli Məmmədov\. .*CV$/);
    expect(screen).toHavePathname(`/received/${received.id}`);
  });

  it("can be those of one job, until all are wanted again", async () => {
    await openApp("/hiring?jobId=job-1");
    expect(await screen.findByText(`Yalnız bu elan: ${received.job.title}`, {}, options)).toBeOnTheScreen();
    expect(
      requests.some(
        (request) => request.startsWith("GET /me/received-applications?") && request.includes("jobId=job-1"),
      ),
    ).toBe(true);
    await press("Bütün elanların müraciətləri");
    await settle();
    expect(screen.queryByText(/^Yalnız bu elan/)).toBeNull();
    expect(requests.filter((request) => request.startsWith("GET /me/received-applications")).at(-1)).not.toContain(
      "jobId",
    );
  });

  it("say when there are none, and when they could not be loaded", async () => {
    server["GET /me/received-applications"] = () => failure(500, "INTERNAL");
    await openApp("/hiring");
    await findButton("Yenidən yoxla");
    server["GET /me/received-applications"] = () => ok({ items: [], nextCursor: null, newCount: 0 });
    await press("Yenidən yoxla");
    expect(await findHeading("Hələ müraciət yoxdur")).toBeOnTheScreen();
  });
});

describe("one application", () => {
  it("shows the applicant, and is accepted without another question", async () => {
    let sent: unknown;
    server[`POST ${detail}/answer`] = ({ body }) => {
      sent = body;
      return ok(examples.answerApplication);
    };
    await open();
    expect(await findHeading("Əli Məmmədov")).toBeOnTheScreen();
    expect(screen.getByText("★ 5,0 · Rəylər: 1")).toBeOnTheScreen();
    expect(screen.getByText("Salam! Axşamlar işləyə bilərəm.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /^Mesaj yaz/ })).toBeNull();
    server[`GET ${detail}`] = () => ok(examples.answerApplication);
    await press("Qəbul et");
    expect(
      await screen.findByText("Müraciəti qəbul etmisən. Namizədə bildiriş göndərildi.", {}, options),
    ).toBeOnTheScreen();
    expect(sent).toEqual({ status: "ACCEPTED" });
    expect(button(/^Zəng et: /)).toBeOnTheScreen();
    await press("Mesaj yaz: Əli Məmmədov");
    expect(screen).toHavePathname(`/chats/${received.applicant.id}`);
  });

  it("is rejected only after asking", async () => {
    let sent: unknown;
    server[`POST ${detail}/answer`] = ({ body }) => {
      sent = body;
      return ok({ ...received, status: "REJECTED", isNew: false });
    };
    await open();
    await press("Rədd et");
    expect(await findHeading("Müraciət rədd edilsin?")).toBeOnTheScreen();
    expect(sent).toBeUndefined();
    await press("Bəli, rədd et");
    expect(
      await screen.findByText("Müraciəti rədd etmisən. Namizədə bildiriş göndərildi.", {}, options),
    ).toBeOnTheScreen();
    expect(sent).toEqual({ status: "REJECTED" });
    // And the other way round
    await press("Cavabı dəyiş");
    expect(await findHeading("Namizəd qəbul edilsin?")).toBeOnTheScreen();
  });

  it("explains when it changed meanwhile, and shows how it is now", async () => {
    server[`POST ${detail}/answer`] = () => failure(409, "CONFLICT", { form: "answerClosed" });
    await open();
    await findButton("Qəbul et");
    server[`GET ${detail}`] = () =>
      ok({
        ...received,
        status: "WITHDRAWN",
        isNew: false,
        message: null,
        resume: null,
        canAccept: false,
        canReject: false,
        applicant: { ...received.applicant, phone: null, email: null },
      });
    await press("Qəbul et");
    expect(await screen.findByText(/^Namizəd bu müraciəti .* geri götürüb/, {}, options)).toBeOnTheScreen();
    expect(screen.queryByText("Salam! Axşamlar işləyə bilərəm.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Qəbul et" })).toBeNull();
    expect(screen.getByText(/cavabın saxlanmadı/)).toBeOnTheScreen();
  });

  it("says why an answer can no longer change", async () => {
    server[`GET ${detail}`] = () => ok({ ...received, status: "ACCEPTED", canAccept: false, canReject: false });
    await open();
    expect(await screen.findByText(/^İş başlayıb və ya bitib/, {}, options)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Cavabı dəyiş" })).toBeNull();
  });

  it("explains one that does not exist", async () => {
    server[`GET ${detail}`] = () => failure(404, "NOT_FOUND");
    await open();
    expect(await findHeading("Müraciət tapılmadı")).toBeOnTheScreen();
    await press("Müraciətlərə bax");
    expect(screen).toHavePathname("/hiring");
  });
});

describe("the CV", () => {
  it("is downloaded with the login, shown, and not kept", async () => {
    await open();
    await press("CV-yə bax");
    await settle();
    const [url, file, { headers }] = phone.downloadFileAsync.mock.calls[0];
    expect(url).toMatch(new RegExp(`/api/v1/resumes/${received.resume?.id}$`));
    expect(file.uri).toBe("file:///cache/received-resumes/cv.pdf");
    expect(headers.Authorization).toBe(`Bearer ${examples.login.token}`);
    expect(phone.preview).toHaveBeenCalledWith({ mimeType: "application/pdf", title: received.resume?.fileName });
    phone.deleteFolder.mockClear();
    await press("Geri");
    expect(phone.deleteFolder).toHaveBeenCalled();
  });

  it("can be saved when no app opens it", async () => {
    phone.canPreview.mockResolvedValue(false);
    const createFile = jest.fn(() => ({ write: phone.write }));
    phone.pickDirectoryAsync.mockResolvedValue({ createFile });
    await open();
    await press("CV-yə bax");
    await press("CV-ni telefonda saxla");
    expect(await screen.findByText("CV seçdiyin qovluqda saxlandı.", {}, options)).toBeOnTheScreen();
    expect(createFile).toHaveBeenCalledWith(received.resume?.fileName, "application/pdf");
    expect(phone.write).toHaveBeenCalledWith(new Uint8Array([1, 2]));
    expect(phone.preview).not.toHaveBeenCalled();
  });

  it.each([
    ["response has status 404", "Bu CV daha yoxdur."],
    ["The network connection was lost", /İnterneti yoxla/],
  ])("says what went wrong: %s", async (message, text) => {
    phone.downloadFileAsync.mockRejectedValue(new Error(message));
    await open();
    await press("CV-yə bax");
    expect(await screen.findByText(text, {}, options)).toBeOnTheScreen();
  });

  it("ends the login when the server refuses it", async () => {
    phone.downloadFileAsync.mockRejectedValue(new Error("Unable to download a file: response has status 401"));
    await open();
    await press("CV-yə bax");
    expect(await findButton("Daxil ol")).toBeOnTheScreen();
  });
});

describe("hired workers", () => {
  it("are shown by job, with the ways to reach them", async () => {
    const call = jest.spyOn(Linking, "openURL").mockResolvedValue();
    await openApp("/hiring?view=workers");
    expect(await screen.findByRole("tab", { name: "İşçilərim" }, options)).toBeSelected();
    expect(await findHeading(hired.job.title)).toBeOnTheScreen();
    expect(screen.getByText("Elansız razılaşmalar")).toBeOnTheScreen();
    expect(screen.getByText(/^Rəy yazmaq olar: /)).toBeOnTheScreen();
    await press(/^Zəng et: /);
    expect(call).toHaveBeenCalledWith(`tel:${hired.hires[0]?.phone}`);
    await press(`Müraciətə bax: Aysel Kərimova, ${hired.job.title}`);
    expect(screen).toHavePathname(`/received/${hired.hires[0]?.id}`);
    await press("Geri");
    await press(/^Profilə bax: Aysel Kərimova/);
    expect(screen).toHavePathname(`/worker/${hired.hires[0]?.worker.id}`);
  });

  it("keep their part of the tab open while another tab is visited", async () => {
    await openApp("/hiring");
    await press(/^Profil/);
    await press(/^İşçilərim\./);
    expect(await screen.findByRole("tab", { name: /^Müraciətlər/ }, options)).toBeSelected();
    await openPart("İşçilərim");
    await press(/^Profil/);
    await press(/^İşçilərim\./);
    expect(await screen.findByRole("tab", { name: "İşçilərim" }, options)).toBeSelected();
  });

  it("can be reviewed once the server allows it", async () => {
    server["GET /me/hires"] = () =>
      ok({
        ...examples.getHires,
        agreements: [],
        items: [
          {
            ...hired,
            completed: true,
            canComplete: false,
            hires: hired.hires.map((hire) => ({ ...hire, canReview: true, reviewsFrom: null })),
          },
        ],
      });
    await openApp("/hiring?view=workers");
    await press(`Rəy yaz: Aysel Kərimova, ${hired.job.title}`);
    expect(screen).toHavePathname("/reviews/write");
    expect(screen).toHaveSearchParams({ jobId: hired.job.id, subjectId: String(hired.hires[0]?.worker.id) });
  });

  it("complete their job after a warning", async () => {
    server["GET /me/hires"] = () => ok({ ...examples.getHires, items: [{ ...hired, completeReminder: true }] });
    server[`POST /me/jobs/${hired.job.id}/complete`] = () => ok(examples.completeJob);
    await openApp("/hiring?view=workers");
    expect(await screen.findByText(/^İş görülübsə, onu tamamla/, {}, options)).toBeOnTheScreen();
    await press(`İşi tamamla: ${hired.job.title}`);
    expect(await screen.findByText(/əvvəlcə qəbul et[^]*geri qaytarmaq olmur/, {}, options)).toBeOnTheScreen();
    expect(asked(`POST /me/jobs/${hired.job.id}/complete`)).toBe(0);
    await press("Bəli, iş tamamlandı");
    await settle();
    expect(asked(`POST /me/jobs/${hired.job.id}/complete`)).toBe(1);
    expect(screen.queryByText("İş tamamlandı?")).toBeNull();
    // Loading the own jobs marks them as seen
    expect(requests.some((request) => request.startsWith("GET /me/jobs"))).toBe(false);
  });

  it("explain a job that was changed elsewhere", async () => {
    server[`POST /me/jobs/${hired.job.id}/complete`] = () => failure(409, "CONFLICT", { form: "jobChanged" });
    await openApp("/hiring?view=workers");
    await press(`İşi tamamla: ${hired.job.title}`);
    await press("Bəli, iş tamamlandı");
    expect(await screen.findByText(/^Elanın vəziyyəti dəyişib/, {}, options)).toBeOnTheScreen();
  });

  it("say when there are none, and lead to the applications", async () => {
    server["GET /me/hires"] = () => ok({ items: [], nextCursor: null, currentCount: 0, pastCount: 0, agreements: [] });
    await openApp("/hiring?view=workers");
    expect(await findHeading("Hazırda işçin yoxdur")).toBeOnTheScreen();
    await press("Keçmiş (0)");
    expect(await findHeading("Hələ keçmiş işçin yoxdur")).toBeOnTheScreen();
    await press("Cari (0)");
    await press("Müraciətlərə bax");
    expect(await screen.findByRole("tab", { name: /^Müraciətlər/ }, options)).toBeSelected();
  });
});
