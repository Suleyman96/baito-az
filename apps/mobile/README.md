# Baito mobile app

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

Restart the app after changing them.

CVs and photos go straight to the file storage: the API gives an address for one upload, and that request never
carries the login. Photos are first made smaller and written as a new JPEG (`src/me/choose-images.ts`), since the API
takes no HEIC, and so that the place where a photo was taken stays on the phone. The website's server in development
stores them on the computer itself.

## An Android build

The release build is shrunk, which the development app is not, so a build must be opened once on a phone or an emulator
before anyone gets it. `plugins/with-room-constructors.js` keeps the code that the shrinker would remove and without
which the app closes at its start.

## The map

- iPhones use Apple Maps (`react-native-maps`, `job-map.tsx`), which needs no key.
- Android uses the website's map: MapLibre with the free tiles of OpenFreeMap (`free-map.tsx`), also without a key or
  an account; see `docs/maps.md`. The line with the names of its makers must stay readable.
- Each phone gets only its own library: `expo.autolinking` in `package.json`.
- Browsers, and Expo Go on Android, have no map and show a list instead.
- The app asks for the position only after the user taps something that needs it, and says why first. The position is
  rounded, stays in memory (`src/location/position.ts`) and is sent only in the `X-Position` header. The area of a map
  search is part of an address, which servers log, so `src/map/areas.ts` puts it on a coarse grid.
- A private person's job has only a rounded point. It is drawn with a circle, a dashed pin with "≈", and without
  directions.
- Screen readers speak only the `title` of a pin. An empty callout keeps the map from showing it as a bubble too.

## Push messages

Push messages are off until the app has a project at Expo. Without a project id, in Expo Go and in browsers the app asks
and sends nothing; the list of notifications in the app always works. To switch them on:

1. Create the project at expo.dev and add its id to `app.json`: `"extra": { "eas": { "projectId": "…" } }`.
2. iPhone: with a membership of the Apple Developer Program, give Expo a push key (`npx eas-cli credentials`).
3. Android: create a Firebase project with the Android app `az.baito.app`. Put its `google-services.json` into this
   folder; `app.config.js` finds it there. Then make a key for a service account (Firebase → Project settings → Service
   accounts) and upload it at expo.dev → the project → Credentials → Android → FCM V1. Git ignores both files. The key
   is secret: delete it from the computer after the upload.
4. Website: set `EXPO_ACCESS_TOKEN` (`apps/web/.env.example` says where it comes from).
5. Run `npx expo prebuild --platform android`, build the app and try it on a phone.

`src/push/push.ts` registers the phone after the login, at every start, and when the token or the language changes. The
system's question comes only after the user has read what it is for (`push-prompt.tsx`): after an application and above
the notifications, above the conversations and after posting a job. When the login ends, the server deletes the token and the phone gives it up. Never log the token.

## Structure

- `src/app`: screens; the file names are the addresses
- `src/api`: the API client, its errors and the shared settings for loading data
- `src/auth`: login, logout and asking for a login only when it is needed. The token is kept only in the
  phone's secure storage (`expo-secure-store`), and in a browser only until the page is reloaded
- `src/storage`: small values kept on the phone. Never put a token, password or position there
- `src/jobs`: loading, filtering and formatting jobs
- `src/applications`: applying and the user's applications. An application status this version does not know is shown
  with a general text (`status.ts`), and `src/api/responses.ts` lets it through
- `src/me`: the user's account, photo, CV and work profile. Saving the work profile replaces all of it, so its form
  starts from what the server has now and sends everything back
- `src/notifications`: the list, its texts and which screen belongs to which type. Types this version does not know get
  a general text
- `src/offers`: offers from employers and the answers to them. Loading them marks them as seen, so only their screen does
- `src/chats`: messages with employers who hired the user. An open conversation asks for new messages every few seconds
  and stops when nobody does anything (`messages.ts`), as on the website. A message is sent with a key of its own, so
  sending it again after a failure never doubles it
- `src/work`: the jobs the user was hired for, now and before
- `src/alerts`: which new jobs the user hears about
- `src/phone-code`: codes from WhatsApp, to confirm the number (`app/confirm-phone.tsx`) or for a new password
  (`app/(auth)/reset-with-code.tsx`). The user writes first. `GET /config` says to which number; without it nothing
  of this is offered
- `src/companies`: employers, their jobs and reviews
- `src/reviews`, `src/reports`: reviews after completed jobs, and reports to the admins
- `src/push`: push messages
- `src/forms`: checking and sending a form with the contract's rules, and asking before unsaved changes are lost
- `src/location`: the user's position and the questions around it
- `src/map`: the area, groups and availability of the map; it is drawn by `src/components/job-map.tsx`
- `src/components`: shared interface pieces
- `src/i18n`: texts in az, en, ja and ru. `az.ts` is the source
- `src/theme`: colours and fonts, from `@baito/tokens`
- `src/test`: sample jobs for tests. The build stops if a file of this folder gets into a released app
- `locales`: the texts of the phone's own questions, by language
- `assets/fonts`: Manrope with the letters Ə and ₼, which it lacks. `scripts/build-fonts.py` adds them from
  the website's small font file and says how to run it

The `web` platform is only for a quick look while developing. The website is `apps/web`.
Add Expo packages with `npx expo install <name>` in this folder, so that they match the SDK.
