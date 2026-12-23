import { useRouter } from "expo-router";

import { getSession } from "./session";

let afterLogin: (() => void) | null = null;

/** Runs what the user wanted to do before they were asked to log in */
export function continueAfterLogin() {
  const action = afterLogin;
  afterLogin = null;
  action?.();
}

export const forgetAfterLogin = () => {
  afterLogin = null;
};

/** For actions that need an account: runs the action now, or after the user has logged in */
export function useRequireLogin() {
  const router = useRouter();
  return (action: () => void) => {
    if (getSession().status === "user") return action();
    afterLogin = action;
    router.push("/login");
  };
}
