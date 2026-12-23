import { useEffect } from "react";
import { AppState } from "react-native";

import { refreshPosition } from "./position";

/** When the app starts or comes back to the front: the user may have moved, or changed the phone's settings */
export function useLocationRefresh() {
  useEffect(() => {
    refreshPosition();
    const appState = AppState.addEventListener("change", (status) => {
      if (status === "active") refreshPosition();
    });
    return () => appState.remove();
  }, []);
}
