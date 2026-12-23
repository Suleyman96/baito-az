import { Stack } from "expo-router";
import { useEffect } from "react";

import { forgetAfterLogin } from "@/auth/require-login";

export default function AuthLayout() {
  // Someone who leaves without logging in has changed their mind about what they wanted to do
  useEffect(() => forgetAfterLogin, []);
  return <Stack screenOptions={{ headerShown: false }} />;
}
