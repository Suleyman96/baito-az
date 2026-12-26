import "server-only";
import { cookies } from "next/headers";

// What a visitor without an account said they look for. It only decides which home page they see

export type HomeChoice = "jobs" | "workers";

const COOKIE_NAME = "baito_home";
const YEAR = 365 * 24 * 60 * 60;

export const isHomeChoice = (value: unknown): value is HomeChoice => value === "jobs" || value === "workers";

/** Reads the request cookie, so callers must render inside <Suspense>. */
export async function getHomeChoice(): Promise<HomeChoice | null> {
  const value = (await cookies()).get(COOKIE_NAME)?.value;
  return isHomeChoice(value) ? value : null;
}

/** Only in a server action. */
export async function setHomeChoice(choice: HomeChoice) {
  (await cookies()).set(COOKIE_NAME, choice, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: YEAR,
  });
}
