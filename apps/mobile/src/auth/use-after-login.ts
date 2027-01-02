import { useRouter } from "expo-router";
import { useState } from "react";

import type { LoginResult } from "./actions";
import { continueAfterLogin } from "./require-login";

/** Takes the user back to where they were asked to log in, or tells an admin about the website */
export function useAfterLogin() {
  const router = useRouter();
  const [websiteOnly, setWebsiteOnly] = useState(false);

  function finish(result: LoginResult) {
    if (result !== "loggedIn") return setWebsiteOnly(true);
    // First, because what follows may open a screen of its own
    if (router.canGoBack()) router.back();
    else router.replace("/");
    continueAfterLogin();
  }
  return { finish, websiteOnly };
}
