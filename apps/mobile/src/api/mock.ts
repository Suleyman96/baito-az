import type { MockAnswer } from "./client";

/**
 * Sample answers for job requests while their endpoints are being built, with EXPO_PUBLIC_MOCK_JOBS (see
 * .env.example). In a release `__DEV__` is false and Metro drops this branch with the file it loads; if it
 * ever did not, metro.config.js stops the build.
 */
export const mockAnswer: MockAnswer | null =
  __DEV__ && process.env.EXPO_PUBLIC_MOCK_JOBS
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- an import would always be in the app
      (require("../dev/mock-jobs") as typeof import("../dev/mock-jobs")).createMock(process.env.EXPO_PUBLIC_MOCK_JOBS)
    : null;
