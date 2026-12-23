import { examples } from "@baito/contracts/examples";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

import { clearSession, endSession, getSession, getToken, restartSession, startSession } from "@/auth/session";

const login = examples.login;

beforeEach(async () => {
  await SecureStore.deleteItemAsync("baito.session");
  await AsyncStorage.clear();
  await AsyncStorage.setItem("baito.installed", "1");
  jest.clearAllMocks();
  restartSession();
});

it("keeps the login over a restart", async () => {
  await startSession(login);
  restartSession();
  expect(await getToken()).toBe(login.token);
  expect(getSession()).toMatchObject({ status: "user", account: { name: login.user.name } });
});

it("writes the token only to the secure storage", async () => {
  await startSession(login);
  expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(jest.mocked(AsyncStorage.setItem).mock.calls)).not.toContain(login.token);
  expect(JSON.stringify(getSession())).not.toContain(login.token);
});

it("forgets the login an earlier installation left in the iPhone's Keychain", async () => {
  await startSession(login);
  await AsyncStorage.clear();
  restartSession();
  expect(await getToken()).toBeNull();
  expect(getSession()).toEqual({ status: "guest", ended: false });
});

it("starts as a guest when the saved login cannot be read", async () => {
  jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error("Could not decrypt"));
  expect(await getToken()).toBeNull();
});

it("works until the app is closed when the phone refuses to keep the login", async () => {
  jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error("Keychain is full"));
  await startSession(login);
  expect(await getToken()).toBe(login.token);
});

it("tells an ended login from a logout", async () => {
  await startSession(login);
  await endSession(login.token);
  expect(getSession()).toEqual({ status: "guest", ended: true });
  restartSession();
  expect(await getToken()).toBeNull();

  await startSession(login);
  await clearSession();
  expect(getSession()).toEqual({ status: "guest", ended: false });
});

it("keeps a new login when an old request is refused late", async () => {
  await startSession(login);
  await endSession("an-older-token");
  expect(await getToken()).toBe(login.token);
});
