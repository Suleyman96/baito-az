import { fireEvent, screen } from "@testing-library/react-native";
import * as Localization from "expo-localization";
import { renderRouter } from "expo-router/testing-library";

jest.mock("expo-localization", () => ({ useLocales: jest.fn() }));

function setPhoneLanguage(languageCode: string) {
  jest.mocked(Localization.useLocales).mockReturnValue([{ languageCode } as Localization.Locale]);
}

const openApp = (initialUrl = "/") => renderRouter("./src/app", { initialUrl });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const heading = (name: string) => screen.getByRole("header", { name });

beforeEach(() => setPhoneLanguage("az"));

it.each([
  ["Xəritə", "/map", "Xəritə növbəti yeniləmədə"],
  ["Seçilmiş", "/saved", "Hələ heç nə seçməmisən"],
  ["Müraciət", "/applications", "Hələ müraciət etməmisən"],
  ["Profil", "/profile", "Profilin burada olacaq"],
])("opens the %s tab with its empty state", async (tab, path, emptyTitle) => {
  await openApp();
  await fireEvent.press(button(tab));
  expect(screen).toHavePathname(path);
  expect(heading(emptyTitle)).toBeOnTheScreen();
});

it("opens a job from the list and goes back", async () => {
  await openApp();
  await fireEvent.press(button(/^Barista, Dəmlik Coffee/));
  expect(screen).toHavePathname("/job/sample-5");
  expect(heading("Barista")).toBeOnTheScreen();
  expect(button("Müraciət et")).toBeDisabled();

  await fireEvent.press(button("Geri"));
  expect(screen).toHavePathname("/");
});

it("opens a job from a link, with back leading home", async () => {
  await openApp("/job/sample-3");
  expect(heading("Yeni il yarmarkasında satıcı")).toBeOnTheScreen();
  await fireEvent.press(button("Geri"));
  expect(screen).toHavePathname("/");
});

it("explains a job that does not exist", async () => {
  await openApp("/job/unknown");
  expect(heading("Bu elan tapılmadı")).toBeOnTheScreen();
});

it("keeps saved jobs in the saved tab", async () => {
  await openApp("/job/sample-5");
  await fireEvent.press(button("Seçilmişlərə əlavə et"));
  expect(button("Seçilmişlərdən çıxar")).toBeOnTheScreen();

  await fireEvent.press(button("Geri"));
  await fireEvent.press(button("Seçilmiş"));
  expect(screen.getByText("Saxlanılan elan: 1")).toBeOnTheScreen();
});

it("filters by text, then clears", async () => {
  await openApp();
  await fireEvent.changeText(screen.getByLabelText("İş axtar"), "kassir");
  expect(heading("Elan sayı: 1")).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText("İş axtar"), "xyz");
  await fireEvent.press(button("Hamısını təmizlə"));
  expect(heading("Yeni elanlar")).toBeOnTheScreen();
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
