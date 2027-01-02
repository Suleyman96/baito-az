import { examples } from "@baito/contracts/examples";
import { fireEvent, screen } from "@testing-library/react-native";

import { visitorSide } from "@/auth/side";
import { notificationScreen } from "@/notifications/describe";
import { button, findHeading, logIn, ok, openApp, options, press, server, setUpApp, startEmployerSession, type } from "@/test/app";

setUpApp();

const employer = { ...examples.login, user: { ...examples.login.user, role: "EMPLOYER" as const } };

it("gives an employer who logs in the tabs of their side", async () => {
  server["POST /auth/login"] = () => ok(employer);
  await openApp("/login");
  await logIn();
  expect(await findHeading("İşçi axtarırsan?")).toBeOnTheScreen();
  await press("Elanlarım");
  expect(screen).toHavePathname("/my-jobs");
  expect(screen.queryByRole("button", { name: "Seçilmiş" })).toBeNull();
  expect(visitorSide.get()).toBe("EMPLOYER");
});

it("opens the form for a new job above the tabs", async () => {
  await startEmployerSession();
  await openApp();
  await press("Elan ver");
  expect(screen).toHavePathname("/my-job/new");
  await press("Geri");
  expect(screen).toHavePathname("/");
});

it("says what is new behind the tabs", async () => {
  server["GET /me"] = () => ok({ ...examples.getMe, role: "EMPLOYER", newApplications: 2, newJobDecisions: 1 });
  await startEmployerSession();
  await openApp();
  expect(await screen.findByRole("button", { name: /^İşçilərim\. .*2/ }, options)).toBeOnTheScreen();
  expect(button(/^Elanlarım\. .*1/)).toBeOnTheScreen();
});

it("registers an employer, with the name of the company", async () => {
  let sent: unknown;
  server["POST /auth/register"] = ({ body }) => {
    sent = body;
    return { status: 201, body: employer };
  };
  await openApp("/register");
  expect(screen.queryByLabelText(/^Şirkətin və ya obyektin adı/)).toBeNull();
  await press("İşçi axtarıram");
  await type("Ad və soyad", "Leyla Quliyeva");
  await type("Şirkətin və ya obyektin adı (istəyə bağlı)", "Dağ Restoranı");
  await type("Email", "leyla@example.com");
  await type("Şifrə", "parol1234");
  await fireEvent.press(screen.getByRole("checkbox"));
  await press("Qeydiyyatdan keç");
  expect(await findHeading("İşçi axtarırsan?")).toBeOnTheScreen();
  expect(sent).toMatchObject({ role: "EMPLOYER", companyName: "Dağ Restoranı", name: "Leyla Quliyeva" });
});

it.each([
  ["NEW_APPLICATION", { pathname: "/received/[id]", params: { id: "a1" } }],
  ["OFFER_REPLY", "/sent-offers"],
  ["OFFER_CANCELLED", "/sent-offers"],
  ["JOB_APPROVED", "/my-jobs"],
])("knows the screen for a notification: %s", (kind, target) => {
  expect(notificationScreen(kind, "job-1", { side: "EMPLOYER", applicationId: "a1" })).toEqual(target);
});
