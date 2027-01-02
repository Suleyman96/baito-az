import { examples } from "@baito/contracts/examples";
import { fireEvent, screen } from "@testing-library/react-native";
import { launchImageLibraryAsync, type ImagePickerAsset } from "expo-image-picker";

import { clearSession } from "@/auth/session";
import { dictionaries } from "@/i18n";
import { addDays, today } from "@/jobs/calendar";
import { formatDate } from "@/jobs/format-job";
import { checkWorkStart, typeTime } from "@/own-jobs/form-values";
import { failure, findButton, findHeading, ok, openApp, options, press, requests, server, settle, setUpApp, startEmployerSession, type } from "@/test/app";

setUpApp();

const detail = examples.getOwnJob;
const address = `/me/jobs/${detail.id}`;
const workDay = addDays(today(), 1);
const findText = (text: string | RegExp) => screen.findByText(text, {}, options);
const count = (request: string) => requests.filter((sent) => sent.startsWith(request)).length;

beforeEach(async () => {
  await startEmployerSession();
  server["GET /districts/sheki/locations"] = () => ok({ items: [{ id: 3802, name: "Şəki şəhəri", center: { latitude: 41.19, longitude: 47.17 } }] });
});

async function choose(field: string, option: string) {
  await press(`${field}: Seç`);
  await fireEvent.press(await screen.findByRole("radio", { name: option }, options));
}

/** A one-day job with everything that is required */
async function fillForm() {
  await findButton("Yoxlamaya göndər");
  await type("Başlıq", "Həyət təmizləmə işi");
  await choose("Kateqoriya", "Xidmət");
  await press("Tarix: Seç");
  if (workDay.slice(0, 7) !== today().slice(0, 7)) await press("Növbəti ay");
  await press(formatDate(workDay, dictionaries.az as never).long);
  await type("Başlama saatı", "0900");
  await type("Müddət, saat", "5");
  await type("Ödəniş, ₼", "45,50");
  await choose("Rayon", "Zaqatala");
  await press("Kənd və ya şəhər: Seç");
  await fireEvent.press(await screen.findByRole("radio", { name: "Zaqatala şəhəri" }, options));
  await type("Təsvir", "Həyətdə yarpaqları yığmaq lazımdır.");
}

const newJob = {
  employmentType: "ONE_DAY",
  title: "Həyət təmizləmə işi",
  description: "Həyətdə yarpaqları yığmaq lazımdır.",
  requirements: "",
  category: "service",
  locationId: 4101,
  workplace: { kind: "PLACE" },
  contactMethod: "PHONE",
  payMin: 45.5,
  payMax: null,
  payPeriod: "JOB",
  workDate: workDay,
  startTime: "09:00",
  durationHours: 5,
  workersNeeded: 1,
  imageUploadIds: [],
};
const created = {
  ...examples.createJob,
  title: newJob.title,
  employmentType: "ONE_DAY",
  category: "service",
  status: "PENDING",
  place: { district: "zaqatala", locationId: 4101, name: "Zaqatala şəhəri" },
};

it("asks a guest to log in", async () => {
  await clearSession();
  await openApp("/my-job/new");
  expect(await findText(/^Elan vermək və elanlarını/)).toBeOnTheScreen();
  expect(requests).not.toContain("GET /me/company");
});

it("shows every mistake at its field before anything is sent", async () => {
  await openApp("/my-job/new");
  await findButton("Yoxlamaya göndər");
  await type("Ödəniş, ₼", "0");
  await type("Neçə nəfər lazımdır", "500");
  await type("Başlama saatı", "2");
  await type("Əlaqə telefonu", "12");
  await press("Yoxlamaya göndər");
  for (const text of [
    /^Başlıq yaz/,
    "Kateqoriya seç.",
    "Tarix və saatı seç.",
    "Müddəti 1–24 saat arasında yaz.",
    "Nəfər sayı 1–100 arasında olmalıdır.",
    /^Məbləğ 0-dan böyük/,
    "Kənd və ya şəhər seç.",
    /^İşi qısa təsvir et/,
    /^Elan göndərilmədi/,
  ]) {
    expect(await findText(text)).toBeOnTheScreen();
  }
  expect(count("POST /me/jobs")).toBe(0);
});

it("sends a new job and says what happens next", async () => {
  let sent: unknown;
  server["POST /me/jobs"] = ({ body }) => {
    sent = body;
    return { status: 201, body: created };
  };
  await openApp("/my-job/new");
  await fillForm();
  expect(screen.getByText("Namizədlər belə görəcək")).toBeOnTheScreen();
  await press("Yoxlamaya göndər");
  expect(await findHeading("Elan yoxlamaya göndərildi")).toBeOnTheScreen();
  expect(sent).toMatchObject(newJob);
  expect(sent).not.toHaveProperty("imageIds");
  await press("Elanlarım");
  await settle();
  expect(screen).toHavePathname("/my-jobs");
});

it("shows what the server refuses, and keeps what was typed", async () => {
  server["POST /me/jobs"] = () => failure(400, "VALIDATION", { workDate: "dateInPast" });
  await openApp("/my-job/new");
  await fillForm();
  await press("Yoxlamaya göndər");
  expect(await findText("Bu vaxt artıq keçib.")).toBeOnTheScreen();
  server["POST /me/jobs"] = () => failure(429, "RATE_LIMITED", { form: "tooManyJobs" });
  await press("Yoxlamaya göndər");
  expect(await findText(/^Gündə ən çox 10 elan/)).toBeOnTheScreen();
  expect(screen.getByLabelText("Başlıq")).toHaveDisplayValue("Həyət təmizləmə işi");
});

it("looks for the job before sending it again after a lost answer", async () => {
  server["POST /me/jobs"] = () => failure(500, "INTERNAL");
  server["GET /me/jobs"] = () => ok({ items: [{ ...created, createdAt: new Date().toISOString() }], nextCursor: null });
  await openApp("/my-job/new");
  await fillForm();
  await press("Yoxlamaya göndər");
  expect(await findText(/Cavab gəlmədi, ona görə/)).toBeOnTheScreen();
  await press("Yoxlamaya göndər");
  expect(await findHeading("Bu elan artıq göndərilib")).toBeOnTheScreen();
  expect(count("POST /me/jobs")).toBe(1);
  await press("Göndərilib, tamamdır");
  expect(await findHeading("Elan yoxlamaya göndərildi")).toBeOnTheScreen();
  expect(count("POST /me/jobs")).toBe(1);
});

it("sends it again when it is not there, and not while that is unknown", async () => {
  server["POST /me/jobs"] = () => failure(500, "INTERNAL");
  await openApp("/my-job/new");
  await fillForm();
  await press("Yoxlamaya göndər");
  await findText(/Cavab gəlmədi, ona görə/);
  server["GET /me/jobs"] = () => failure(500, "INTERNAL");
  await press("Yoxlamaya göndər");
  await settle();
  await findButton("Yoxlamaya göndər");
  expect(count("POST /me/jobs")).toBe(1);
  server["GET /me/jobs"] = () => ok(examples.getOwnJobs);
  server["POST /me/jobs"] = () => ({ status: 201, body: created });
  await press("Yoxlamaya göndər");
  expect(await findHeading("Elan yoxlamaya göndərildi")).toBeOnTheScreen();
  expect(count("POST /me/jobs")).toBe(2);
});

it("needs the pin once the user wants to show one, and forgets it with the place", async () => {
  let sent: { workplace?: unknown } = {};
  server["POST /me/jobs"] = ({ body }) => {
    sent = body as typeof sent;
    return { status: 201, body: created };
  };
  await openApp("/my-job/new");
  await fillForm();
  await press("Nişanla göstərirəm");
  await press("Yoxlamaya göndər");
  expect(await findText(/^Nişanı xəritəyə qoy və ya/)).toBeOnTheScreen();
  await press("Nişanı xəritəyə qoy");
  await press("Yerin mərkəzi");
  await press("Nişanı bura qoy");
  await press("Yoxlamaya göndər");
  await findHeading("Elan yoxlamaya göndərildi");
  expect(sent.workplace).toEqual({ kind: "PIN", latitude: 41.6316, longitude: 46.6448 });
});

describe("an existing job", () => {
  const photo = { id: "image-1", url: "https://example.com/1.jpg" };
  beforeEach(() => {
    server[`GET ${address}`] = () => ok({ ...detail, images: [photo] });
  });

  it("stays on the site when only the pay changes", async () => {
    let sent: unknown;
    server[`PUT ${address}`] = ({ body }) => {
      sent = body;
      return ok(examples.updateJob);
    };
    await openApp(`/my-job/${detail.id}`);
    expect(await screen.findByLabelText("Başlıq", {}, options)).toHaveDisplayValue("Ofisiant");
    await type("Ən azı, ₼", "4");
    expect(await findText("Bu dəyişikliklərlə elan saytda qalır.")).toBeOnTheScreen();
    await press("Yadda saxla");
    expect(await findText("Elan saytda görünməyə davam edir.")).toBeOnTheScreen();
    expect(sent).toMatchObject({
      employmentType: "PART_TIME",
      payMin: 4,
      payMax: null,
      payPeriod: "HOUR",
      locationId: 3802,
      workplace: { kind: "COMPANY" },
      contactPhone: "+994500000002",
      imageIds: ["image-1"],
      imageUploadIds: [],
      workDate: null,
    });
  });

  it("warns that a new text goes to the admins first, and leaves out removed photos", async () => {
    let sent: unknown;
    server[`PUT ${address}`] = ({ body }) => {
      sent = body;
      return ok({ ...examples.updateJob, status: "PENDING" });
    };
    await openApp(`/my-job/${detail.id}`);
    await screen.findByLabelText("Başlıq", {}, options);
    await type("Başlıq", "Baş ofisiant");
    expect(await findText(/^Bu dəyişikliklərdən sonra elan yenidən/)).toBeOnTheScreen();
    await press("Sil: şəkil 1");
    await press("Yadda saxla və yoxlamaya göndər");
    expect(await findText(/^Elan yenidən yoxlamaya göndərildi/)).toBeOnTheScreen();
    expect(sent).toMatchObject({ title: "Baş ofisiant", imageIds: [] });
  });

  it("names a new photo as saved when the answer to saving it was lost", async () => {
    const sent: { imageIds?: string[]; imageUploadIds?: string[] }[] = [];
    jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///cache/1.HEIC", width: 800, height: 600 } as ImagePickerAsset] });
    server["POST /uploads"] = ({ body }) => {
      expect(body).toMatchObject({ purpose: "JOB_IMAGE" });
      return { status: 201, body: { ...examples.createUpload, id: "upload-1" } };
    };
    server["POST /uploads/upload-1/complete"] = () => ok({ ...examples.completeUpload, id: "upload-1" });
    server[`PUT ${address}`] = ({ body }) => {
      sent.push(body as (typeof sent)[number]);
      return sent.length === 1 ? failure(500, "INTERNAL") : ok({ ...examples.updateJob, status: "PENDING" });
    };
    await openApp(`/my-job/${detail.id}`);
    await press("Şəkil əlavə et");
    await findButton("Sil: şəkil 2");
    await press("Yadda saxla və yoxlamaya göndər");
    await findText(/test-request/);
    server[`GET ${address}`] = () => ok({ ...detail, images: [photo, { id: "image-2", url: photo.url }] });
    await press("Yadda saxla və yoxlamaya göndər");
    await findText(/^Elan yenidən yoxlamaya göndərildi/);
    expect(sent[0]).toMatchObject({ imageIds: ["image-1"], imageUploadIds: ["upload-1"] });
    expect(sent[1]).toMatchObject({ imageIds: ["image-1", "image-2"], imageUploadIds: [] });
  });

  it("shows the company's point only with its place", async () => {
    await openApp(`/my-job/${detail.id}`);
    await press("Rayon: Şəki");
    await fireEvent.press(await screen.findByRole("radio", { name: "Zaqatala" }, options));
    expect(await findText(/^Kənd və ya şəhər dəyişdi/)).toBeOnTheScreen();
  });

  it("says that a completed job is final", async () => {
    server[`PUT ${address}`] = () => failure(409, "CONFLICT", { form: "jobChanged" });
    await openApp(`/my-job/${detail.id}`);
    await screen.findByLabelText("Başlıq", {}, options);
    await type("Ən azı, ₼", "4");
    await press("Yadda saxla");
    expect(await findHeading("Bu elanı dəyişmək olmur")).toBeOnTheScreen();
  });

  it("says when it cannot be loaded", async () => {
    server[`GET ${address}`] = () => failure(404, "NOT_FOUND");
    await openApp(`/my-job/${detail.id}`);
    expect(await findButton("Yenidən yoxla")).toBeOnTheScreen();
  });

  it("is copied as a new one without its photos", async () => {
    let sent: unknown;
    server["POST /me/jobs"] = ({ body }) => {
      sent = body;
      return { status: 201, body: { ...created, title: detail.title } };
    };
    await openApp(`/my-job/new?from=${detail.id}`);
    expect(await findText(/^Bu, əvvəlki elanının surətidir/)).toBeOnTheScreen();
    expect(requests).toContain(`GET ${address}?purpose=copy`);
    expect(screen.queryByRole("button", { name: "Sil: şəkil 1" })).toBeNull();
    await press("Yoxlamaya göndər");
    await findHeading("Elan yoxlamaya göndərildi");
    expect(sent).toMatchObject({ title: "Ofisiant", imageUploadIds: [], payMin: 3.5 });
  });
});

it("asks before leaving what was typed", async () => {
  await openApp("/my-jobs");
  await press("Yeni elan");
  await findButton("Yoxlamaya göndər");
  await type("Başlıq", "Yarımçıq");
  await fireEvent.press(screen.getAllByRole("button", { name: "Geri" }).at(-1)!);
  expect(await findText("Dəyişdirdiklərin hələ yadda saxlanmayıb.")).toBeOnTheScreen();
});

it("writes the colon of a time by itself", () => {
  expect(["9", "09", "093", "0930", "1", "18:3", "18000"].map(typeTime)).toEqual(["09", "09", "09:3", "09:30", "1", "18:3", "18:00"]);
});

it("accepts a start from now on to 90 days ahead", () => {
  expect(checkWorkStart(null, "")).toEqual({ workDate: "dateRequired", startTime: "dateRequired" });
  expect(checkWorkStart(workDay, "24:00")).toEqual({ startTime: "dateRequired" });
  expect(checkWorkStart(addDays(today(), -1), "10:00")).toEqual({ workDate: "dateInPast" });
  expect(checkWorkStart(addDays(today(), 92), "10:00")).toEqual({ workDate: "dateTooFar" });
  expect(checkWorkStart(workDay, "23:59")).toEqual({});
});
