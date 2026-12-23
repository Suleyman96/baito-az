import { focusManager, onlineManager, QueryClient, useQueryClient } from "@tanstack/react-query";
import { addNetworkStateListener, getNetworkStateAsync, NetworkStateType, type NetworkState } from "expo-network";
import { useEffect, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

import { getSession, onSessionChange } from "@/auth/session";

import { ApiError, type ApiErrorCode } from "./errors";

/** Another try may help; for the rest the answer would be the same */
const temporary: ApiErrorCode[] = ["NETWORK", "TIMEOUT", "INTERNAL"];
const maxRetries = 2;

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        retry: (failures, error) =>
          failures < maxRetries && error instanceof ApiError && temporary.includes(error.code),
      },
      // Without internet a form says so at once, instead of waiting and being sent later as a surprise
      mutations: { networkMode: "always", retry: false },
    },
  });
}

/** Only a certain "no connection" counts: an unknown kind of network may well work */
const isOnline = ({ type }: NetworkState) => type !== NetworkStateType.NONE;

/** Asks the phone again, for a "try again" button */
export async function checkConnection() {
  const state = await getNetworkStateAsync().catch(() => null);
  if (state) onlineManager.setOnline(isOnline(state));
}

export const useIsOnline = () =>
  useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true,
  );

/** Keeps requests in step with the phone: its connection, the app coming back to the front, and the login */
export function useQueryLifecycle() {
  const queryClient = useQueryClient();

  useEffect(() => {
    checkConnection();
    const network = addNetworkStateListener((state) => onlineManager.setOnline(isOnline(state)));
    const appState = AppState.addEventListener("change", (status) => {
      if (Platform.OS !== "web") focusManager.setFocused(status === "active");
    });
    return () => {
      network.remove();
      appState.remove();
    };
  }, []);

  useEffect(
    () =>
      onSessionChange(() => {
        const { status } = getSession();
        // Jobs come with what this person did with them: saved, applied, and an address given only to them
        if (status === "user") queryClient.invalidateQueries({ queryKey: ["jobs"] });
        if (status !== "guest") return;
        // The next person to use this phone must not see the last one's data
        queryClient.removeQueries({ queryKey: ["me"] });
        queryClient.resetQueries({ queryKey: ["jobs"] });
      }),
    [queryClient],
  );
}
