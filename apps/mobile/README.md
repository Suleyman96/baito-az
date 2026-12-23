# Baito.az mobile app

Expo SDK 58, Expo Router and TypeScript, for iOS and Android. The plan is in `docs/architecture-plan.md`.

Run from the repository root, after `npm ci`:

| Command | What it does |
|---|---|
| `npm start -w @baito/mobile` | Starts the app; press `w` to see it in a browser |
| `npm run lint -w @baito/mobile` | Lint |
| `npm run typecheck -w @baito/mobile` | Generates the route types, then checks types |
| `npm test -w @baito/mobile` | Tests |

- `src/app`: screens; the file names are the addresses
- `src/components`: shared interface pieces
- `src/jobs`: job types, formatting and filters. `sample-jobs.ts` is temporary data until the API is connected
- `src/i18n`: texts in az, en, ja and ru. `az.ts` is the source
- `src/theme`: colours and fonts, from `@baito/tokens`

The `web` platform is only for a quick look while developing. The website is `apps/web`.
Add Expo packages with `npx expo install <name>` in this folder, so that they match the SDK.
