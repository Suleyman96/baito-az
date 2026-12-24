# Baito.az: Architecture Plan

**Status:** draft for the owner's approval. No code has been changed.
**Based on:** `main` plus the two branches about to merge, and the approved design "Concept E".

"Checked" means read in our code or in the official documentation. "Not verified" means someone must confirm it.

## 1. Recommendation

- **Keep the current Next.js app and database.** The business rules are good and tested. Do not rewrite them.
- **Put web and mobile in one repository**, using npm workspaces. Do not add Turborepo yet.
- **Move the business logic into one service layer.** Website server actions and a new `/api/v1` both call it.
- **Build the mobile app with Expo.** Share rules, data types, common translations and design tokens. Do not share UI components.
- **Move files out of PostgreSQL before launch.** Today's upload design will fail on Vercel.
- **Launch the website first, then the apps.** The website does not need to wait for the app stores.

## 2. Repository structure

```
apps/web/            Next.js: pages, server actions, /api/v1, prisma/, vercel.json
  src/server/services/   business logic (the only new code that touches the database)
apps/mobile/         Expo app (iOS + Android)
packages/contracts/  Zod schemas, response types, error codes, validation rules
packages/i18n/       translations used by BOTH apps (errors, categories, statuses)
packages/tokens/     colours, spacing, radius, category colours and icon paths
```

Screen texts stay inside each app, so web and mobile developers do not edit the same files.

| Option | Decision | Why |
|---|---|---|
| **npm workspaces** | **Yes** | We already use npm. Expo and Next.js both support it (checked). |
| Turborepo | Not now | It caches builds and skips unchanged work. We have two apps and three small packages with no build step, so the gain is small. CI path filters do most of it. Add it later if CI becomes slow. |
| Two repositories | Rejected (main alternative) | Each API change would need two PRs and a published package. The types would soon differ. |

**Good news:** Expo SDK 58 uses React 19.3.0, the same version as our website (checked). Two React versions can break the mobile app, so upgrade both apps in the same PR.

## 3. API

**Style:** REST with JSON, as Next.js route handlers under `/api/v1`. I rejected tRPC because old app versions stay on phones for a long time, and a plain versioned API handles that better.

**One service layer**

```
web form   -> server action  \
                               service(viewer, input) -> ok + data | error code
mobile app -> /api/v1 route  /
```

- Services do not know about cookies, forms, redirects or page refresh. Actions and routes handle those.
- Permission checks live in the service, so web and mobile follow the same rules.
- `/api/v1` accepts only a Bearer token or an anonymous user, and **ignores cookies**. This avoids cross-site request attacks.
- Website changes continue through server actions.

**Versioning:** in v1 we only add fields. A breaking change needs v2. The app sends its version, and the server can answer 426, "please update".

**Endpoints** (all under `/api/v1`)

| Group | Endpoints |
|---|---|
| Setup | `GET /config` (categories, districts, minimum app version), `GET /districts/{slug}/locations` |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/password-reset` |
| Jobs | `GET /jobs`, `GET /jobs/map`, `GET /jobs/{id}` |
| Companies, workers | `GET /companies`, `/companies/{id}`, `/workers`, `/workers/{id}` |
| Saved | `GET /me/saved-jobs`, `PUT` and `DELETE /me/saved-jobs/{jobId}` |
| Applications | `POST /jobs/{id}/applications`, `GET /me/applications`, `POST /me/applications/{id}/withdraw` |
| Profile | `GET`, `PATCH`, `DELETE /me`; `PUT /me/worker-profile`, `/me/avatar`, `/me/resume`, `/me/password` |
| Offers, reviews | `GET /me/offers`, `POST /me/offers/{id}/reply`, `GET /me/reviews`, `POST /reviews` |
| Sessions, push | `GET /me/sessions`, `DELETE /me/sessions/{id}`, `PUT /me/push-token` |
| Notifications | `GET /me/notifications`, `POST /me/notifications/read` |
| Files | `POST /uploads`, `POST /uploads/{id}/complete`, `GET /resumes/{id}` |
| Safety | `POST /reports` |
| Employer (**later**) | `/employer/jobs`, `/employer/applications`, `/employer/offers` |

Admin stays web-only.

**Filters:** the new design allows several districts, categories and job types together. Today's search accepts one of each, so the contract uses lists.

**Errors:** the server sends codes and each app translates them. We reuse today's error keys, such as `phoneTaken`.

```json
{ "error": { "code": "VALIDATION", "fields": { "phone": "phoneInvalid" }, "requestId": "..." } }
```

Status codes: 401 not logged in, 403 not allowed, 404 not found, 409 conflict, 413 too large, 422 invalid input, 426 update the app, 429 too many requests.

**Pagination:** `?limit=20&cursor=...` returns `{ items, nextCursor }`. The app treats the cursor as an unknown text, so we can improve it later. The website keeps page numbers in its links. The map returns at most 300 pins and says when there are more.

**Validation:** Zod schemas move to `packages/contracts`. The package must not import Prisma or Next.js. A test checks that its lists (job types, statuses) match the database.

## 4. Mobile login

Today a random token is in a cookie and only its SHA-256 hash is in the database. This works for mobile too, with no JWT and no refresh token.

| Topic | Design |
|---|---|
| Token | The same random 32 bytes and the same `Session` table. The app sends `Authorization: Bearer`. |
| New `Session` fields | `kind` (WEB or MOBILE), `deviceName`, `lastUsedAt` |
| Lifetime | Web: 30 days, as today. Mobile: 90 days, extended at most once a day while used. |
| Storage on phone | `expo-secure-store` (Keychain or Keystore). Never in normal app storage. |
| Reinstall on iOS | The Keychain can keep old data, so the app clears it on first start. |
| Revocation | Delete the row and access stops at the next request. Logout, block, password change and account deletion already delete sessions. The user also gets a device list. |

**Code change:** "log out other devices" now reads the cookie. It must receive the session ID instead.
**Security gap:** we limit failed logins per account, but not registrations or requests per IP address. Add these limits before the API is public.

## 5. Data changes

One backend PR adds all of these. Nobody else edits `schema.prisma` during this phase.

| Change | Design |
|---|---|
| **Saved jobs** | `SavedJob(userId, jobId, createdAt)`, unique per user and job. Needs login. Expired jobs stay in the list, shown as closed. |
| **Job position** | `Job.latitude`, `longitude`, `geoSource` (PIN, COMPANY, PLACE), `geoExact` |
| **Place position** | `latitude` and `longitude` on `Location` and `District` |
| **Push** | `DevicePushToken(token, userId, sessionId, platform, locale)`. Deleting the session deletes the token. |
| **Notifications** | Add a type and a unique "send once" key. Today only employers get them, one per application. The design promises job seekers a message when the employer answers, and that does not exist yet. |
| **Uploads, reports** | `Upload` (temporary files) and `Report` (job, user, review or offer, plus reason) |
| **Profile, job** | `WorkerProfile.availableDays` (we have only weekdays/weekends) and optional `Job.requirements` |

**When the employer gives no pin**
1. Use the job's own pin.
2. If not set, use the company's point, when the employer confirms the work is there.
3. If not set, use the centre of the village or town, then of the district. Show "≈" and never pretend it is exact.

Our 4,598 places have no coordinates today. They can come from GeoNames or OpenStreetMap, matched by name and checked by hand for the first districts. Match quality and licence text are **not verified**. We should not fill them from Google, because its terms limit storing coordinates to 30 days in most cases (checked).

**Privacy**
- A private person's one-day job may be at their home. Private persons get an approximate position by default, and only the rounded point is stored.
- The job seeker's own position is never stored, and is rounded to about 100 m before sending.

**PostGIS: not necessary.** Select jobs inside a map rectangle with a normal index, then calculate and sort distances in our code. This is enough for thousands of active jobs. Reconsider at tens of thousands.

**Travel time: leave it out of the launch.** "9 min by metro" needs a paid route service, with one calculation per person per job. I could not confirm public transport data for Azerbaijan, and Google's terms do not clearly allow saving the results. Instead:
- Show straight-line distance ("2,6 km").
- Under about 2 km, show an estimated walking time marked "≈".
- Add a "Directions" button that opens Google Maps.
- Later, if wanted, calculate one route only when a user taps a job.

**Other differences between the design and our data**

| In the design | Today | Proposal |
|---|---|---|
| "Təsdiqlənmiş" (verified) badge | No such data | Hide until there is a real check |
| "Switch to employer mode" | One role per account | Remove for launch (decision 4) |
| "Daily earnings" filter | Pay is per month, day, hour or job | Keep today's filter by pay period |
| No rejected status, no dark mode | Both exist | Designer adds them |
| AZ, RU, EN only | Japanese also exists | Keep all four |

## 6. Files and uploads

**The problem (checked):** Vercel accepts 4.5 MB per request by default, but a CV can be 5 MB and five images up to 15 MB. Normal responses have the same limit, so **downloading** a large CV can fail too. Vercel has a 20 MB option, but it is a beta and needs a paid plan.

**Solution:** send files directly to private object storage.

1. The client asks `POST /uploads`. The server checks the user, type and size, and returns a temporary upload address. The website asks through a server action.
2. The client sends the file directly to storage.
3. The client calls `complete`. The server checks the real file content with today's rules and removes hidden photo data, such as GPS position.
4. The client saves the job, CV or profile with the upload ID.

- **Service:** Vercel Blob in private mode, because it needs no extra company account. I have **not verified** direct upload from React Native, so test this first. If it fails, use Cloudflare R2.
- CVs still pass our permission check on every download. Large files are streamed.
- Image addresses `/api/images/{id}` stay the same.
- A daily task deletes unused uploads. Account deletion must also delete stored files.
- There is no live data, so we need no file migration.

**Built** as described in [files.md](files.md), with a script for old files in case there are any. Not tried yet with a real store and a real phone.

## 7. Mobile stack

| Part | Choice | Why |
|---|---|---|
| Base | **Expo SDK 58**, development builds | No native projects to maintain by hand. Bare React Native adds work without a benefit for us. |
| Navigation | Expo Router | Recommended for new Expo apps. Gives typed routes and links that open the app. |
| Server data | TanStack Query | Caching, retry, infinite lists, instant "save" |
| Maps | `react-native-maps`, Google on both platforms | Same map everywhere. `expo-maps` offers Google only on Android (checked). Google addresses must not be shown on a non-Google map, so Apple Maps would be a licence risk. |
| Styles | React Native `StyleSheet` + our tokens | Fewer dependencies and less upgrade risk than Tailwind for native |
| Push | `expo-notifications` + Expo push service | One system for both platforms |
| Files | Expo image and document pickers | Images are made smaller and saved as JPEG before upload |

**First version:** job seekers only. Browsing works without login. Employers use the website, which works on phones.

## 8. Design tokens

`packages/tokens` has one TypeScript file with light and dark colours, spacing, radius, text sizes, and the ten category colours and icon paths.

- **Mobile** imports it directly.
- **Web** gets a generated `tokens.css`, used by Tailwind 4. CI fails if the file is out of date.
- We keep today's names (`--brand`, `--accent`, `--surface`), so existing pages take the new colours without being rewritten.

Main colours: navy `#0B1B33`, blue `#2457F5`. The designer must check that the Manrope font has `ə`, `Ə` and `₼`. Japanese needs a system font.

## 9. Testing and CI/CD

| Level | Tool | Covers |
|---|---|---|
| Rules | Vitest (exists) | Validation, dates, pay |
| Services and API | Vitest + real PostgreSQL in CI (**new**) | Permissions, errors, search, sessions |
| Web end-to-end | Playwright (**new**) | Register, search, save, apply with CV, post a job, admin approval |
| Mobile | Component tests + a few Maestro flows | Login, search, map, apply |
| By hand | QA on real phones | Location, push, camera, slow internet |

**On each PR:** lint, types, tests and build, only for changed parts. Changes in `packages/` test both apps.

**Web release:** Vercel, with preview deployments using a separate database. Nothing runs database migrations in production today, so DevOps must add this step. Keep Vercel functions near the database (the default region is in the USA).

**Mobile release:** Expo EAS builds test versions when a PR has a label, and store versions from a release tag. Small JavaScript fixes can use over-the-air updates.

**Monitoring:** add error tracking for web and mobile before launch.

## 10. Order of work

Each item is one branch `feature/<name>` and one PR. Large items can be split.

**Phase 0: foundation**

| # | PR | Role | Needs |
|---|---|---|---|
| 0.1 | Merge the two waiting branches | PM | none |
| 0.2 | Move the site to `apps/web`, no behaviour change | DevOps | 0.1. **Blocks everyone.** |
| 0.3 | Contracts, error codes, example responses | Architect | 0.2 |
| 0.4 | Tokens + new theme | Designer + Web | 0.2 |
| 0.5 | All database changes from section 5 | Backend | 0.2 |
| 0.6 | CI with PostgreSQL, Playwright start | DevOps + QA | 0.2 |
| 0.7 | Empty Expo app with five tabs | Mobile 1 | 0.2 |
| 0.8 | Test direct upload from a phone | Mobile 2 | 0.7 |

0.3 to 0.7 can run in parallel, with 3-4 people at a time.

**Phase 1: features, three parallel lines**

| Backend | Web | Mobile |
|---|---|---|
| B1 Sessions, auth service, auth API, limits (0.3, 0.5) | W1 Header, bottom tabs, job card (0.4) | M1 API client, login (0.3; real server: B1) |
| B2 Search, map, distance, place data (0.3, 0.5) | W2 New home page (W1, B2) | M2 Home, search, filters (0.3, 0.4; real server: B2) |
| B3 File storage (0.5, 0.8) | W3 List + map with pay pins, location permission (W1, B2) | M3 Map and location (M2) |
| B4 Saved jobs, applications (B1) | W4 Job page, apply, saved jobs (W1, B3, B4) | M4 Job page, apply, saved (M1; real server: B3, B4) |
| B5 Notifications and push (B4) | W5 Job form: map pin, new uploads (B2, B3) | M5 Profile, CV, applications (M1; real server: B3, B6) |
| B6 Profile, offers, reviews, reports (B1) | W6 Restyle other pages, report button (W1, B6) | M6 Push, offers, reviews, report, delete account (B5, B6) |

Items in brackets are what each PR needs. Mobile can start before the backend is ready, using the example responses from 0.3.

**Phase 2: launch**

| # | Item | Role |
|---|---|---|
| L1 | Production hosting, database, backups, domain, email, monitoring | DevOps |
| L2 | Full test, security review, accessibility | QA + Reviewer |
| **Website launch** | **After B1-B6, W1-W6, L1, L2** | Owner approves |
| V1 | Phone verification over WhatsApp, [section 12](#12-phone-verification-over-whatsapp). Starts with a trial; doesn't hold up the website launch | Backend + Web |
| L3 | Links that open the app, store pages, beta test | Mobile + DevOps |
| **App launch** | **After M1-M6, L3 and store approval** | Owner approves |

L1 can start during phase 1. Push delivery inside B5 can move after the website launch.

**Rules to avoid collisions**
- Only Backend changes `prisma/` and `src/server/services/`.
- Contract changes are small, separate PRs approved by the Architect.
- Server actions keep their names and inputs while Backend moves their logic, so web forms do not break.
- Only one open PR at a time may change shared web files (layout, `globals.css`, `JobCard`).

## 11. Risks and decisions

| Risk | What we do |
|---|---|
| The folder move conflicts with other work | Do it alone, directly after 0.1, with no other PR open |
| Google Maps costs grow | Restrict keys, set budget alerts and daily limits, load maps only when needed |
| Village positions are missing or wrong | Show "≈", check the first districts by hand, let employers place a pin |
| Few jobs near the user | Widen the search area automatically and show district results |
| Store rejection | Apple requires in-app account deletion, and reporting and blocking for user content. Google also requires a web link for deletion (checked). The site has admin blocking but no report button, so we add one. Blocking between users may also be needed. |
| Legal texts | Privacy text must mention location, push and file storage. Operator details are still to be filled in. Ask a local lawyer; I am not one. |

**Decisions for the owner**

| # | Decision | My recommendation | Paid account |
|---|---|---|---|
| 1 | Launch the website before the apps? | **Yes** | none |
| 2 | Hosting | Vercel paid plan. I understand the free plan is not for commercial sites; **confirm in their terms**. | Vercel: check the current price |
| 3 | Database provider | Managed PostgreSQL in Europe with daily backups | Yes: check the current price |
| 4 | Can one account be both job seeker and employer? | Not at launch. It changes many permission rules. | none |
| 5 | Employer features in the app? | Second app version | none |
| 6 | Travel time | Distance only at launch | none (route service later: check the current price) |
| 7 | File storage | Vercel Blob, or Cloudflare R2 if the test fails | Usage-based: check the current price |
| 8 | Maps | Google on web and mobile | Google Cloud billing: check the current price |
| 9 | Store accounts | Register as a company if you have one. New **personal** Google accounts must first run a test with 12 people for 14 days in a row (checked). | Apple Developer and Google Play: check the current price |
| 10 | Mobile builds | Expo EAS; start on the free plan if its limits are enough | Expo: check the current price |
| 11 | Email and domain | Keep Resend and verify the domain. Without email, password reset does not work. | Domain and Resend: check the current price |
| 12 | Exact position for private persons' jobs | Approximate by default | none |

**To start, we need decisions 1, 4, 5, 6 and 12.** Decisions 2, 3, 7 and 8 are needed during phase 1. The store accounts (9) can take time to approve, so open them early.

## 12. Phone verification over WhatsApp

Today nobody checks that a phone number typed at sign-up belongs to the person. The owner decided on 2026-12-25 to add a check over WhatsApp and to try the free way first. "Checked" below means read in Meta's documentation on that day; nothing has been tried yet.

**Free way: the user writes to us**
1. The user types a phone number at sign-up. The site shows a button that opens WhatsApp with a ready message and a one-time code. On a computer it shows a QR code.
2. The user sends the message to our number.
3. Meta calls our webhook with the message. If the code is right and the sender's number equals the typed one, the number is marked as verified and the open page continues.

We send no reply, so there is nothing to pay: Meta doesn't charge for messages from users to businesses (checked).

**Weak point: the number can be missing.** For people who use a WhatsApp username, Meta may leave the phone number out of the webhook (checked). Then we can't compare, and the user needs the fallback.

**Fallback: we send the code.** An authentication message costs about $0.02 for Azerbaijan (from price lists of other companies, not verified with Meta). It is built only if the trial shows that it is needed. Signing up with email always stays possible.

**Rules**
- Only for sign-up with a phone number and for changing the number, never at each login.
- The code is random, stored as a hash, tied to the browser that asked for it, works once and expires after 10 minutes.
- The message says in plain words that the sender is confirming a Baito.az account, so nobody confirms a stranger's account unknowingly.
- The webhook checks Meta's signature, and message texts and numbers are never logged.
- Requests are limited per number and per IP address, like sign-up. The paid fallback also gets a daily spending limit.
- Accounts that exist already keep working; they are asked to verify later.
- The privacy policy must name WhatsApp (Meta) before this goes live.

| Step | Item | Needs |
|---|---|---|
| V1.1 | Trial with Meta's test number: does the message arrive, is the number included, also for someone with a username? Read Meta's messaging policy for anything against this use | Meta developer account (owner) |
| V1.2 | Decide: free way alone, or with the paid fallback | V1.1, owner |
| V1.3 | Verified date on the user, one-time codes, webhook, limits | V1.2 |
| V1.4 | Sign-up and settings pages in four languages, privacy text | V1.3 |
| V1.5 | A separate phone number for the site, Meta business account, live test | Owner, V1.4 |

**Not verified:** whether Meta's policy allows this use, whether the test number receives messages from any phone, and whether Meta asks for company documents.

### Critical Files for Implementation
- `apps/web/prisma/schema.prisma` (now `prisma/schema.prisma`)
- `apps/web/src/lib/auth/session.ts` (now `src/lib/auth/session.ts`)
- `apps/web/src/lib/jobs.ts` (now `src/lib/jobs.ts`)
- `apps/web/src/server/services/files.ts`, `apps/web/src/server/storage`
- `apps/web/src/lib/job-actions.ts` (now `src/lib/job-actions.ts`)
