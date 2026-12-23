// The oldest versions of the mobile app that may still use /api/v1. Older ones get 426 and ask the user to
// update. Raise a version only after the new one is in that store.
export const MIN_APP_VERSION = { ios: "1.0.0", android: "1.0.0" } as const;
