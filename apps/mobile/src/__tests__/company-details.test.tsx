import { examples } from "@baito/contracts/examples";
import { fireEvent, screen } from "@testing-library/react-native";

import {
  button,
  failure,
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
  type,
} from "@/test/app";

setUpApp();

const company = examples.getMyCompany;
const employer = {
  ...examples.getMe,
  role: "EMPLOYER",
  company: { id: company.id, name: company.name, logo: company.logo, isPrivatePerson: false },
};
const nameLabel = "Şirkətin və ya obyektin adı (istəyə bağlı)";

let sent: unknown;
beforeEach(async () => {
  sent = undefined;
  server["GET /me"] = () => ok(employer);
  server["PUT /me/company"] = ({ body }) => {
    sent = body;
    return ok(company);
  };
  await startEmployerSession();
});

const openForm = async () => {
  await openApp("/company-details");
  await screen.findByLabelText(nameLabel, {}, options);
};

it("sends everything back, changed or not, with the place on the map", async () => {
  await openForm();
  expect(screen.getByLabelText(nameLabel)).toHaveDisplayValue(company.companyName ?? "");
  await type("Qısa təsvir (istəyə bağlı)", "Yeni təsvir");
  await type("Facebook", "facebook.com/restoran");
  await press("Yadda saxla");
  await settle();
  expect(sent).toEqual({
    companyName: company.companyName,
    description: "Yeni təsvir",
    phone: company.phone,
    address: company.address,
    position: company.position,
    socialLinks: { instagram: "@ali.mammadov", facebook: "facebook.com/restoran", tiktok: null, telegram: null },
  });
  expect(screen).toHavePathname("/");
});

it("saves a private person, who has no name of a company and no place", async () => {
  await openForm();
  await type(nameLabel, "");
  await press("Nişanı sil");
  await press("Yadda saxla");
  await settle();
  expect(sent).toMatchObject({ companyName: "", position: null });
});

it("shows what is wrong at its field, and keeps what was typed", async () => {
  server["PUT /me/company"] = () => failure(409, "CONFLICT", { companyName: "companyNameTaken" });
  await openForm();
  await type(nameLabel, "Bərəkət Market");
  await press("Yadda saxla");
  expect(await screen.findByText(/^Bu adla şirkət artıq var/, {}, options)).toBeOnTheScreen();
  expect(screen.getByLabelText(nameLabel)).toHaveDisplayValue("Bərəkət Market");

  server["PUT /me/company"] = () =>
    failure(422, "VALIDATION", { instagram: "socialInvalid", position: "locationInvalid" });
  await press("Yadda saxla");
  expect(await screen.findByText("Instagram istifadəçi adı və ya linki düzgün deyil.", {}, options)).toBeOnTheScreen();
  expect(screen.getByText("Xəritədəki yer düzgün deyil. Yenidən seç.")).toBeOnTheScreen();
});

it("asks before it drops unsaved changes", async () => {
  await openForm();
  await type("Ünvan (istəyə bağlı)", "Başqa küçə 1");
  await press("Geri");
  expect(await findHeading("Dəyişikliklər itsin?")).toBeOnTheScreen();
  await press("Saxlamadan çıx");
  await settle();
  expect(screen).toHavePathname("/");
  expect(sent).toBeUndefined();
});

it("explains a failure, and does not start from old data", async () => {
  server["GET /me/company"] = () => failure(500, "INTERNAL");
  await openApp("/company-details");
  await press("Yenidən yoxla");
  expect(screen.queryByLabelText(nameLabel)).toBeNull();
  server["GET /me/company"] = () => ok(company);
  await press("Yenidən yoxla");
  expect(await screen.findByLabelText(nameLabel, {}, options)).toBeOnTheScreen();
});

it("is reached from the profile, next to the own page", async () => {
  await openApp("/profile");
  await press("Şirkət məlumatlarını dəyiş");
  expect(screen).toHavePathname("/company-details");
  await screen.findByLabelText(nameLabel, {}, options);
  await fireEvent.press(button("Geri"));
  await press("Səhifəmə bax");
  expect(screen).toHavePathname(`/company/${company.id}`);
  expect(requests).toContain("GET /me/company");
});
