# Baito API

The API for the mobile app, under `/api/v1`. The exact fields are in `packages/contracts`; this page explains the rules around them. Background: `architecture-plan.md`, sections 3 to 6.

The server is built: every endpoint of the contract answers.

## Using the contract

```ts
import { buildPath, endpoints, errorResponseSchema, type ResponseOf } from "@baito/contracts";
import { examples } from "@baito/contracts/examples"; // development and tests only

buildPath("getJobs", {}, { types: ["ONE_DAY"], districts: ["zaqatala", "qax"] });
// "/api/v1/jobs?types=ONE_DAY&districts=zaqatala%2Cqax"

endpoints.getJobs.response.parse(json); // checked JobsPage
const jobs: ResponseOf<"getJobs"> = examples.getJobs;
```

`endpoints` holds the method, path, login rule, query, body and response of every endpoint. The package needs no build step and uses only `zod`.

## Requests

| Header | When |
|---|---|
| `Authorization: Bearer <token>` | Logged-in requests. Cookies are ignored. |
| `X-App-Version: 1.0.0`, `X-App-Platform: ios` or `android` | Always |
| `X-Position: 41.634,46.643` | `getJobs` and `getJob`, when the user shared a location. Make it with `formatPosition()`, which rounds to about 100 m. |

The position is a header because web addresses are written to server logs, and the position must never be stored. The server must not log this header or cache answers to requests that have it.

- **Login:** `register` and `login` return the token once. It lasts 90 days and is extended while used.
- **Dates:** moments are UTC, `2026-12-26T05:00:00.000Z`. Days are Azerbaijani calendar days, `2026-12-26`.
- **Pay:** numbers in AZN with a `period`. Both amounts `null` means by agreement.
- **Lists in a query:** separated by commas, `districts=zaqatala,qax`. Values of one filter are joined with "or", different filters with "and".
- **Positions:** `approximate: true` means show "≈", also with the distance. Private persons' jobs are always approximate.
- **Addresses:** a private person's written address is never public. A job seeker gets it as `address` of their own application, and of that job, once they are accepted and until the job is completed.
- **Names of categories, districts and professions:** the API sends codes. The app translates them, with names from `getConfig` for what it does not know.

## Pages

`?limit=20&cursor=...` returns `{ items, nextCursor }`. The limit is at most 50. Send `nextCursor` back unchanged, with the same filters; `null` means the last page. Do not read or build cursors. Cursors of lists by distance are encrypted; one that is refused (422 `cursor: invalid`) means: load the list from the start.

`getSessions`, `getMyReviews`, `getLocations` and `getWorkerOffers` return everything at once. `getJobsMap` and `getWorkersMap` return at most 300 pins, with `truncated: true` when there are more.

## Errors

```json
{ "error": { "code": "VALIDATION", "fields": { "phone": "phoneInvalid" }, "requestId": "..." } }
```

| Code | Status | Meaning |
|---|---|---|
| `UNAUTHENTICATED` | 401 | Token missing, expired or ended: delete it and ask for login. From `login`: `form: invalidCredentials`. |
| `FORBIDDEN` | 403 | Not allowed, for example `form: seekersOnly`, `form: employersOnly` or `form: blocked` |
| `NOT_FOUND` | 404 | Does not exist, or the user may not know that it does |
| `CONFLICT` | 409 | Clashes with saved data, for example `phone: phoneTaken` or `form: offerClosed` |
| `TOO_LARGE` | 413 | `size: imageTooLarge` or `resumeTooLarge` |
| `VALIDATION` | 422 | Invalid input |
| `UPDATE_REQUIRED` | 426 | The app is too old. `getConfig` still works. |
| `RATE_LIMITED` | 429 | Wait for the seconds in `Retry-After`. `form: tooManyAttempts` after failed logins, `tooManyRequests` for the rest. |
| `INTERNAL` | 500 | Our mistake. Show `requestId`. |

`fields` gives one key per field, and `form` for a problem of no single field. Keys are the website's own (`FIELD_ERROR_KEYS`), so translations can be shared. A wrong current password is 422 with `currentPasswordWrong`, so it never logs the user out. A missing one is 422 with `currentPasswordRequired`.

## Endpoints

Login: `none` = not needed, `optional` = adds personal data, `user` = needed, `seeker` = job seekers only, `employer` = employers only (403 `seekersOnly` or `employersOnly` for the others). With `optional`, a token that no longer works still gives 401, so the app learns that the login ended; without a token the answer is public.

| Name | Request | Login | Notes |
|---|---|---|---|
| `getConfig` | `GET /config` | none | Categories, districts, professions, oldest allowed app version |
| `getLocations` | `GET /districts/{slug}/locations` | none | Towns and villages of a district. `center` is where a map for choosing a point can start; `null` when it is not known |
| `register` | `POST /auth/register` | none | Duplicates: 409 with `emailTaken`, `phoneTaken`, `companyNameTaken`. 429 `tooManyRequests` |
| `login` | `POST /auth/login` | none | 401 `invalidCredentials`, 429 `tooManyAttempts`. After a correct password also 403 `blocked` or `adminsUseWebsite` |
| `logout` | `POST /auth/logout` | user | Also stops push messages to this phone |
| `requestPasswordReset` | `POST /auth/password-reset` | none | Same answer whether or not the account exists. The link opens the website. 429 `tooManyRequests` |
| `resetPasswordWithCode` | `POST /auth/password-reset/code` | none | A new password with a code from WhatsApp (below), for the number the user wrote from. Logs out everywhere. 422 `code: codeWrong`, also for a number without an account. 409 `useEmail` or `notConfirmed` when the number was not confirmed before and the account has another way in. 429 `tooManyRequests` |
| `getJobs` | `GET /jobs` | optional | Filters in `jobsQuerySchema`. `sort=distance` and `radiusKm` need `X-Position` (422 `position: positionRequired`; 422 `position: locationInvalid` when the header cannot be read). Jobs without a position come last by distance and are in no radius. `sort=workStart` lists only one-day jobs that have not started. `q` also finds districts by the start of their name, in any language of the site. |
| `getJobsMap` | `GET /jobs/map` | none | `north`, `south`, `east`, `west` and the same filters. Jobs without a position are left out. At most 300 pins, the newest; `truncated` says that there are more. A pin has the job's title, type, category, employer, place and pay, never a street address; with `position.approximate` it must look different from an exact one. |
| `getJob` | `GET /jobs/{id}` | optional | 404 when the job is no longer listed; with `form: jobStarted` for a one-day job that has just started, which is listed only until its `workStart`. `address` is null for a private person, except for the job seeker they accepted. `contact` is what the employer chose, see below. |
| `getCompanies` | `GET /companies` | none | Companies that hire now, most jobs first |
| `getCompany` | `GET /companies/{id}` | none | Its jobs: `GET /jobs?companyId=`. `address` is null for a private person. |
| `getWorkers` | `GET /workers` | none | Job seekers who show their profile. Same filters and order as on the website |
| `getWorkersMap` | `GET /workers/map` | none | The same filters as the list, without pages. A pin is a profession in a village or town (or the middle of its district), never a name or an address, and always `approximate`; many share one point. People in a place without a known centre are left out |
| `getWorker` | `GET /workers/{id}` | optional | `profile` is `null` when hidden, except for its owner; name, rating and the newest 20 reviews stay public. 404 for anyone who is not a job seeker |
| `getSavedJobs` | `GET /me/saved-jobs` | user | Closed jobs stay, with `open: false`. Jobs waiting for approval after a change and jobs of blocked employers are left out until they are back. No distance |
| `saveJob` | `PUT /me/saved-jobs/{jobId}` | user | Repeating it changes nothing. 404 `jobUnavailable` for a job that is not listed |
| `unsaveJob` | `DELETE /me/saved-jobs/{jobId}` | user | Repeating it changes nothing |
| `apply` | `POST /jobs/{id}/applications` | seeker | Sends the current CV. Applying again returns the first application with 200. After withdrawing it makes that application new again (201, same id), at most 5 times a day. At most 30 new applications a day in all (429 `tooManyRequests` for both). 404 `jobUnavailable`, or `jobStarted` for a one-day job that has just started, 422 `resumeRequired` (in `form`). |
| `withdrawApplication` | `POST /me/applications/{id}/withdraw` | seeker | Until the job is completed, also after being accepted. The employer is told and loses the CV, message and contacts; the job seeker loses a private person's address. Repeating it changes nothing. 409 `notWithdrawable` once rejected or completed |
| `getMyApplications` | `GET /me/applications` | seeker | `address` is set only when a private person accepted the application. `work` (date, hours, village or town, and `contact`, see below) is set for every accepted one, also when the job is closed or archived, until it is completed; not when the employer is blocked or deleted their account |
| `getMe` | `GET /me` | user | Account, CV, work profile, unread counts. For an employer also `company`, `newApplications` and `newJobDecisions` |
| `updateMe` | `PATCH /me` | user | Changes only the fields sent. A new `email` or `phone`, or `null` for one, needs `currentPassword`: 422 `currentPassword: currentPasswordRequired` or `currentPasswordWrong`, 429 `tooManyAttempts`. Values that stay the same need none. The old email gets a message in `locale` when the email changes, and unused password reset links stop working when either changes. 409 `emailTaken` or `phoneTaken`, 429 `tooManyRequests` after many new ones. A link that cannot be read gives `socialInvalid` under its own name, for example `instagram` |
| `deleteMe` | `DELETE /me` | user | JSON body with `confirm` and `password`. 403 `deleteNotAllowed` for admins. |
| `saveWorkerProfile` | `PUT /me/worker-profile` | seeker | Replaces the whole profile, and saves name, phone and links. A `phone` that is not the account's needs `currentPassword`, as in `updateMe`. Photos not in `portfolioImageIds` are deleted. 409 `phoneTaken`, 429 `tooManyRequests` after many new numbers, 422 `locationInvalid` when the place is not in `district` |
| `setAvatar` | `PUT /me/avatar` | user | `uploadId: null` removes it |
| `setResume` | `PUT /me/resume` | seeker | `uploadId: null` removes it |
| `changePassword` | `PUT /me/password` | user | Logs out every other device. 429 `tooManyAttempts` |
| `setWhatsapp` | `PUT /me/whatsapp` | user | The WhatsApp number when it is not the phone, of any country, and whether everyone sees it on the public profile. A new one needs `currentPassword`, as in `updateMe`. 409 `number: phoneTaken` |
| `confirmPhone` | `POST /me/phone/confirm` | user | Shows with a code from WhatsApp that `codeNumber` of `getMe` is the user's. 422 `code: codeWrong`, 429 `tooManyRequests` |
| `getOffers` | `GET /me/offers` | seeker | Marks the returned offers as seen, so do not load it in advance |
| `replyToOffer` | `POST /me/offers/{id}/reply` | seeker | 404 `offerClosed` when it is not theirs or was withdrawn, 409 `offerClosed` when already answered |
| `cancelOffer` | `POST /me/offers/{id}/cancel` | seeker | Calls off an accepted offer while `canCancel` is true; the employer is told. 409 `offerClosed` otherwise |
| `getWork` | `GET /me/work` | seeker | `view=current` (all at once, with `agreements`: accepted offers about no job) or `view=past` (pages). `contact` and `address` only from an accepted application while the work is ahead |
| `getOwnJobs` | `GET /me/jobs` | employer | The employer's own jobs in every status, newest first, with the counts of their applications. `can` says what is possible now: show only those buttons. Marks the decisions about the returned jobs as seen, so do not load it in advance |
| `createJob` | `POST /me/jobs` | employer | Waits for an admin (`PENDING`). Errors under the names of the body's fields; 422 `imageUploadIds: uploadInvalid` or `imagesTooMany`. At most 10 a day: 429 `tooManyJobs`. When the answer is lost, look in `getOwnJobs` before sending it again: a second request makes a second job |
| `getOwnJob` | `GET /me/jobs/{id}` | employer | With `form`, the values for the job form. `?purpose=copy` gives them for a new job. Also marks its decision as seen |
| `updateJob` | `PUT /me/jobs/{id}` | employer | Replaces everything. A new text, category, contact, type or photo sends the job back to the admins (`PENDING`); with only another pay, time or place, or fewer photos, a listed job stays `ACTIVE`. 422 `workplace: pinRequired` when the place changed but the pin did not. 409 `jobChanged` for a completed job |
| `closeJob` | `POST /me/jobs/{id}/close` | employer | Off the site. Applicants without an answer are told. This and the next three: repeating it changes nothing, 409 `jobChanged` when the job's status does not allow it |
| `reopenJob` | `POST /me/jobs/{id}/reopen` | employer | Back to the admins (`PENDING`). Not once the work of a one-day job has started: edit it with a new date |
| `reactivateJob` | `POST /me/jobs/{id}/reactivate` | employer | An archived job is listed again at once. A one-day job needs `workDate` and `startTime` (422 `workDate`), the others `{}` |
| `completeJob` | `POST /me/jobs/{id}/complete` | employer | Final. Opens the reviews with the people who were hired; applicants without an answer are told |
| `getReceivedApplications` | `GET /me/received-applications` | employer | Applications to the employer's jobs, or to one (`jobId`). `newCount` is always of all. Marks nothing as seen |
| `getReceivedApplication` | `GET /me/received-applications/{id}` | employer | With message, CV and contacts; only the name and photo after a withdrawal. Marks it as seen, so do not load it in advance. The CV's file: `getResumeFile` |
| `answerApplication` | `POST /me/received-applications/{id}/answer` | employer | `ACCEPTED`, `REJECTED`, `REVIEWED` or `NEW` (takes the answer back). The job seeker is told. 409 `answerClosed` when `canAccept` or `canReject` no longer holds |
| `getWorkerOffers` | `GET /workers/{id}/offers` | employer | For the offer form: the own jobs that can be named, which offers still wait for an answer, and all that were sent to this person. 404 `notAvailable` for anyone who is not a job seeker |
| `sendOffer` | `POST /workers/{id}/offers` | employer | 404 `notAvailable` when the profile is hidden, 422 `jobId: jobInvalid` for a job that is not listed, 409 `alreadySent` while the same offer waits, 429 `tooMany` after the day's limit |
| `getSentOffers` | `GET /me/sent-offers` | employer | Marks the returned answers as seen, so do not load it in advance |
| `cancelSentOffer` | `POST /me/sent-offers/{id}/cancel` | employer | As `cancelOffer`, from the employer's side |
| `getHires` | `GET /me/hires` | employer | The people who were hired, by job. `view` and pages as in `getWork` |
| `getMyCompany` | `GET /me/company` | employer | What others see of the employer, with the point where the job form's "at our address" is. `companyName` is `null` for a private person |
| `updateMyCompany` | `PUT /me/company` | employer | Replaces all but the links, of which only those sent change. Jobs at the company's point move with it. 409 `companyName: companyNameTaken`, 422 `position: locationInvalid`. The logo is `setAvatar`, WhatsApp `setWhatsapp` |
| `getChats` | `GET /me/chats` | user | Everyone the user can write to or has written with. A conversation opens with an accepted application or offer and then stays open |
| `getChat` | `GET /me/chats/{userId}` | user | At most 50 messages, the oldest first: the newest, those `after` a number (an open screen asks every few seconds), or those `before` one. Marks nothing as read. 404 for someone the user has nothing to do with |
| `sendChatMessage` | `POST /me/chats/{userId}/messages` | user | Make a random `clientKey` for each message and keep it when sending again: then it is saved once, and the answer is 200 instead of 201. 409 `chatClosed`, 429 `tooManyRequests` |
| `readChat` | `POST /me/chats/{userId}/read` | user | Everything up to `seq` was shown. Repeating it, or a lower number, changes nothing |
| `reportChat` | `POST /me/chats/{userId}/report` | user | The admins get a copy of the other person's latest 20 messages. 404 when there are none, 429 `tooManyRequests` |
| `getJobAlerts` | `GET /me/job-alerts` | seeker | The districts and categories the user hears about, and how many they can have |
| `addJobAlert` | `POST /me/job-alerts` | seeker | `null` means any. One that exists already comes back with 200. 409 `tooManyAlerts` |
| `deleteJobAlert` | `DELETE /me/job-alerts/{id}` | seeker | 404 for one that is not the user's own |
| `getMyReviews` | `GET /me/reviews` | user | Received, written, and still to write |
| `createReview` | `POST /reviews` | user | Open once a one-day job is over, 7 days after hiring for other jobs, or when the job is completed; also for accepted offers about a job. 403 `notParticipant` or `selfReview`, 409 `notCompleted` or `alreadyReviewed` |
| `getSessions` | `GET /me/sessions` | user | Devices where the user is logged in |
| `deleteSession` | `DELETE /me/sessions/{id}` | user | 404 for a session that is not the user's own |
| `setPushToken` | `PUT /me/push-token` | user | Send after login and whenever the token or language changes. A login has one token and a token belongs to one login: the newest wins |
| `getNotifications` | `GET /me/notifications` | user | The app writes the texts from `type`. Newest first. Reading the list marks nothing as read |
| `readNotifications` | `POST /me/notifications/read` | user | `{ "ids": [...] }` or `{ "all": true }` |
| `createUpload` | `POST /uploads` | user | See below. 403 `employersOnly` (`JOB_IMAGE`) or `seekersOnly` (`PORTFOLIO`, `RESUME`), 413 if too large, 429 `tooManyRequests` |
| `completeUpload` | `POST /uploads/{id}/complete` | user | Checks the real file: 422 `form: imageType` or `resumeType`, 413 if too large; then start again with a new upload. 422 `uploadInvalid` if the file has not arrived or it is too late. Can be repeated; 429 `tooManyRequests` when one file is sent for checking more than 5 times |
| `getResumeFile` | `GET /resumes/{id}` | user | The file itself, not JSON. 404 for everyone it was not sent to. |
| `createReport` | `POST /reports` | user | Repeating it changes nothing. 404 for what the user cannot see, 422 `targetId: invalid` for their own things, 429 `tooManyRequests`. Only admins see reports; the reported person is not told |

Admins use the website only: they cannot log in here, and the tokens of an account that becomes an admin give 401.

**Sending a file:** call `createUpload`, send the file to the `url` it returns with that `method` and those `headers`, call `completeUpload`, then use the id as `uploadId` (`setAvatar`, `setResume`) or in `portfolioUploadIds` (`saveWorkerProfile`) or `imageUploadIds` (`createJob`, `updateJob`; at most 5 photos a job). An unusable id gives 422 `uploadInvalid`. Images: JPEG, PNG or WebP up to 3 MB. CVs: PDF, DOC or DOCX up to 5 MB.

- The body is the file's bytes, not a form (`multipart/form-data`). Send only the given headers, never the user's token: the address is not ours.
- Send the file within 15 minutes, call `completeUpload` within an hour and use the id within a day. An id works once.
- If sending fails, ask for a new address. The answer of storage has its own format; look only at the status (2xx is good).
- A picture can come back smaller or as another type: the server draws it anew, without place and time. Convert HEIC to JPEG first.

**Notifications and push:**

| `type` | To | Pushed when |
|---|---|---|
| `NEW_APPLICATION`, `APPLICATION_WITHDRAWN` | employer | someone applied, or took it back |
| `APPLICATION_STATUS` | job seeker | the employer set the application to reviewed, accepted or rejected. Only the newest answer is kept, and none after a withdrawal |
| `NEW_OFFER` | job seeker | an employer sent an offer |
| `OFFER_REPLY` | employer | the job seeker accepted or declined |
| `OFFER_CANCELLED` | either side | the other side cancelled an accepted offer |
| `JOB_ARCHIVED` | employer | the listing period of their job ended |
| `JOB_APPROVED`, `JOB_REJECTED` | employer | an admin reviewed their job. Only the newest review is kept. `rejectReason` is the admin's reason, if they gave one and the job is still rejected; it is never pushed |
| `NEW_JOB` | job seeker | a job was published that one of their alerts asks for (`addJobAlert`) |
| `JOB_CLOSED` | job seeker | a job they applied to was closed or completed before its employer answered them |

- A push message has a title and a text in the token's `locale`, and `data` with `notificationId`, `type` and, when there is one, `jobId`, `applicationId` or `offerId`. It names the job, never a person. Read the rest from the API.
- Notifications also become read when the user sees the matter elsewhere: `getOffers` and `getSentOffers` for the offers they return, `getOwnJobs` and `getOwnJob` for decisions and archived jobs, `getReceivedApplication` for that application, and the website's pages for applications, offers and own jobs.
- Accepted and rejected applications, reviewed jobs, job offers, the answers to them and their cancellation are also emailed; jobs of an alert once a day, together, when the account has an email.
- A new chat message is pushed too, when it is still unread after 10 seconds; of several in a row only the last. It is not in the list of notifications: its `data` has `type` `NEW_MESSAGE` and `chatUserId`, the user the conversation is with. It says neither who wrote nor what.
- Every notification and every conversation has its own `threadId`, so phones show them one by one and a tap opens the right screen. Android still puts many of them together.
- Push is best effort: a message can be missing or come late. The list is what counts, so load it when the app opens.

### Codes from WhatsApp

`whatsapp` of `getConfig` has our number and a ready message in each language; `null` means that codes are not offered. The user sends that message from their own WhatsApp (`https://wa.me/<digits>?text=...`), and the answer has six digits that work once, for `codeMinutes`. The app sends them to `confirmPhone` or `resetPasswordWithCode`. We never write first: `whatsapp.md` explains why.

### The contact of a job

`contact` of `getJob`, and of `work` in an accepted application, has one of three forms. Applying on the site or in the app works with each of them.

| `method` | Other fields | Show |
|---|---|---|
| `PHONE` | `phone`: the job's number, or else the company's | A call button |
| `WHATSAPP` | `phone`, and `url`, a `wa.me` link | A button that opens `url` |
| `SITE_ONLY` | `phone`, always `null` | Nothing: applying is the only way. To someone accepted: that the employer will contact them |

`SITE_ONLY` also stands for a job whose employer has no number. When the employer chose it, no answer about the job has a number. The company's own number stays in `getCompany`. The examples are `jobContactExamples`.

## On the server

```
src/app/api/v1/**/route.ts   one line per endpoint: names it and calls a service
src/server/api/              shared by all endpoints: login, checks, errors, headers
src/server/services/         the rules, also used by the website's server actions
```

To add an endpoint that is in the contract:

1. Write a service in `src/server/services`. It takes a `Viewer` and checked input, and returns `ok(data)` or `fail(code, fields)`. Permission checks belong here. No cookies, forms, redirects or refresh.
2. Add its route file. `endpoint()` reads the login rule, query, body, status and response from the contract; `route()` answers 404 in JSON for the other methods.

   ```ts
   export const { GET, POST, PUT, PATCH, DELETE } = route({
     GET: endpoint("getSessions", ({ viewer }) => listSessions(viewer)),
   });
   ```

   When a repeated request finds what an earlier one made, the route returns `okExisting(data)`: 200 instead of 201.
3. If a website form does the same thing, let its server action call the service too.
4. Add tests to `apps/web/tests/integration` (`npm run test:integration`; `DATABASE_URL` must be a local database for testing).

Answers are `no-store` unless the endpoint sets `publicCache`. An unexpected error gives 500 and a log line with the same `requestId`, never with what was sent.

**Limits** (`src/server/services/rate-limit.ts`), counted in PostgreSQL and shared by the website and the API:

| | Per account | Per IP address |
|---|---|---|
| Failed logins | 10 in 15 minutes | 100 in 15 minutes |
| Sign-ups | 10 per hour | 30 per hour |
| Password resets | 5 per hour (and 3 emails) | 30 per hour |
| Wrong current passwords (changing it, deleting the account) | 10 in 15 minutes | – |
| New emails and phones of a logged-in user | 10 per hour | – |
| Reports | 10 per hour, 30 per day | – |
| New applications | 30 per day, and 5 per day for one job after withdrawing | – |
| New jobs | 10 per day | – |

"Account" is the email or phone sent, registered or not; for the current password it is the logged-in user. Only hashes are stored, and they are removed after the window.

**The IP address** comes from `x-vercel-forwarded-for`, which Vercel writes itself, and only when `VERCEL` is set. So on Vercel, keep "Automatically expose System Environment Variables" on and put no other proxy in front. On another host no header is trusted until `CLIENT_IP_HEADER` names the one its proxy always sets; without it only the limits per account work, and the log says so once.

## Changing the contract

Old app versions stay on phones for months, so within `v1`:

1. **Allowed:** a new endpoint, a new optional request field, a new response field, a new notification type, a new error code or key.
2. **Not allowed:** removing or renaming anything, changing a type, making a response field `null` that never was, making a request field required, making a check stricter.
3. **A new value in any other fixed list** (job type, status, pay period) breaks old apps. Raise `minAppVersion` first, or make it part of `v2`.
4. Each change is its own small PR, approved by the architect, with the schema, the example and this page together. Tests fail when they disagree.
5. Database enums and the website's error keys must match the contract. `apps/web/src/lib/__tests__/contracts.test.ts` checks this.
