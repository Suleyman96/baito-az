# Baito.az mobile app

Expo SDK 58, Expo Router and TypeScript, for iOS and Android. The plan is in `docs/architecture-plan.md`.

Run from the repository root, after `npm ci`:

| Command | What it does |
|---|---|
| `npm start -w @baito/mobile` | Starts the app; press `w` to see it in a browser |
| `npm run lint -w @baito/mobile` | Lint |
| `npm run typecheck -w @baito/mobile` | Generates the route types, then checks types |
| `npm test -w @baito/mobile` | Tests |

## The API

The app uses the website's API (`docs/api.md`), typed and checked with `@baito/contracts`. In development it
sends its requests to Metro, which passes `/api` on to the website's server, so neither a phone nor a browser
needs any special permission from the API. Start the website (`npm run dev`) first, then the app.

Settings for development go into `apps/mobile/.env.local`; `.env.example` lists them:

- `API_PROXY_TARGET`: where Metro finds the website's server
- `EXPO_PUBLIC_MOCK_JOBS`: sample jobs while the job endpoints are being built. It is for development only: a
  released app has no such code, and the build stops if a file of `src/dev` gets into it

Restart the app after changing them.

## Structure

- `src/app`: screens; the file names are the addresses
- `src/api`: the API client, its errors and the shared settings for loading data
- `src/auth`: login, logout and asking for a login only when it is needed. The token is kept only in the
  phone's secure storage (`expo-secure-store`), and in a browser only until the page is reloaded
- `src/storage`: small values kept on the phone. Never put a token, password or position there
- `src/jobs`: loading, filtering and formatting jobs
- `src/components`: shared interface pieces
- `src/i18n`: texts in az, en, ja and ru. `az.ts` is the source
- `src/theme`: colours and fonts, from `@baito/tokens`
- `src/dev`: sample data for development
- `assets/fonts`: Manrope with the letters Ə and ₼, which it lacks. `scripts/build-fonts.py` adds them from
  the website's small font file and says how to run it

The `web` platform is only for a quick look while developing. The website is `apps/web`.
Add Expo packages with `npx expo install <name>` in this folder, so that they match the SDK.
