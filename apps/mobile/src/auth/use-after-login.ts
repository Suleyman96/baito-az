import { useRouter } from "expo-router";
import { useState } from "react";

import type { LoginResult } from "./actions";
import { continueAfterLogin } from "./require-login";

/** Takes the user back to where they were asked to log in, or tells an employer or an admin about the website */
export function useAfterLogin() {
  const router = useRouter();
  const [websiteOnly, setWebsiteOnly] = useState<"employer" | "admin" | null>(null);

  function finish(result: LoginResult) {
    if (result !== "loggedIn") return setWebsiteOnly(result);
    // First, because what follows may open a screen of its own
    if (router.canGoBack()) router.back();
    else router.replace("/");
    continueAfterLogin();
  }
  return { finish, websiteOnly };
}
