# Baito.az

A local job board for a rural district in Azerbaijan — connecting people looking for part-time and full-time work with local employers (shops, restaurants, farms, schools).

> **日本語の概要:** アゼルバイジャンの地方向けの求人サイトです。地元の求職者と雇用主をつなぎ、アルバイト・正社員の求人を検索・掲載できます。アゼルバイジャン語・英語・日本語・ロシア語の4言語に対応しています。

## Why

In small districts, job openings are usually shared in Facebook groups and WhatsApp chats. They get lost quickly, can't be searched, and don't reach people outside those groups. Baito.az collects them in one place that is searchable, filterable and works well on a phone.

## Features

**Done**
- Job list with keyword search and filters (job type, category, area), with pagination
- Filters live in the URL, so search results can be shared as links, and the form works without JavaScript
- Job detail page with employer contact info
- 4 languages: Azerbaijani, English, Japanese, Russian. The language is detected from the browser's `Accept-Language` header
- Input validation of query parameters with Zod (invalid values are ignored, never crash the page)
- Mobile-first UI with light/dark mode
- Filter by district (Zaqatala, Balakən, Qax, Şəki) and by village within the district
- Employers post jobs: full-time, part-time, or a **one-day job** with date, start time, duration, number of workers and pay for the whole job or per hour (e.g. "5 hours of yard cleaning on 15 October"). Private persons can post too; the company name is optional
- New jobs wait for **admin approval**; employers see the status on "My jobs". One-day jobs disappear from the list once their start time has passed
- Employers manage their jobs: **edit** (an edited job goes back to admin review), **close** when the worker is found, **reopen** (also reviewed), and **duplicate** an old job as a new one (handy for recurring one-day jobs)
- **Profile** page: name and contacts, business details shown on jobs, password change (logs out other devices)
- **Pay per month, day or hour** for every job type; one-day jobs can also be paid for the whole job
- **Profile photos** for job seekers and employers (an employer's photo is the company logo), and up to **5 optional images per job**, with previews; images are shrunk in the browser and type-checked on the server from their bytes
- **Jobs on a map**: `/map` has the job list beside Google Maps with the same filters: pay on the pins, close pins joined into one, a card for the chosen job, "search this area" and, when the visitor asks for it, the nearest jobs first. Jobs without an exact place have a pin with "≈" and a circle. The visitor's position is rounded to about 100 m, is kept only in the open page and is never part of an address. Without a key, or when the map cannot load, the page says so and shows the list
- **Where a job is on the map**: at the company's point, at a pin the employer puts, or in the middle of its village or town ("≈"); a private person's pin is rounded. Rules and Google's terms: `docs/maps.md`
- **Company location**: an optional address and a point picked on **Google Maps**, shown on the company and job pages; a private person's address only to the candidate they accepted, until the job is completed (needs `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`; without it, addresses and "Open in Google Maps" links still work)
- **CVs and online applications**: job seekers upload a CV (PDF, DOC, DOCX; checked from the file's bytes) and apply with an optional message. A CV is required for full-time jobs, optional for part-time and one-day jobs. One application per job; seekers see their status on the job page and under "My applications", and can **withdraw** until the job is completed (not after a rejection): the employer is told and no longer sees the CV, message and contacts. They can apply again while the job is open
- **Saved jobs**: a heart on every job, and a page with the saved ones, where closed jobs stay visible as closed
- **Employers review applications**: per job or all together, with the applicant's profile, contacts, message and CV (PDF preview in the page, download for Word), and set the status (New / Reviewed / Accepted / Rejected). New and withdrawn applications are counted in the header
- **Reporting**: logged-in people can report a job, person, review, offer or answer, with a reason and an optional text. The reported person is not told
- **Admin panel**: overview (jobs waiting for review, active jobs, one-day jobs today and tomorrow, new users), review queue with an optional rejection reason shown to the employer, all jobs by status with search and "take down", and users with search by name, phone or email, **blocking** (a blocked user is logged out everywhere, cannot log in, and their jobs are hidden), and **reports** about jobs, people, reviews and offers, which an admin marks as handled (deleted 12 months later)
- Sign up / log in with **email or mobile number** + password. Users pick a role at sign-up (job seeker or employer); browsing needs no account, only applying and posting do. After logging in, users return to the page they came from

**Planned**
- [ ] New design (Concept E)
- [ ] API and mobile app (see `docs/architecture-plan.md`)
- [ ] Jobs near me
- [ ] Launch

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components / Partial Prerendering) |
| Language | TypeScript |
| Database | PostgreSQL + Prisma 7 (driver adapter `@prisma/adapter-pg`) |
| Styling | Tailwind CSS 4 |
| Validation | Zod |
| Testing | Vitest, Playwright (see `docs/testing.md`) |
| CI | GitHub Actions (lint, typecheck, unit, integration and end-to-end tests, build) |

## Repository

One repository with npm workspaces. Run every command from the root.

| Folder | What it is |
|---|---|
| `apps/web` | The website (Next.js), its database schema and migrations |
| `packages/contracts` | The API's request and response types, error codes, example answers and shared validation rules (see `docs/api.md`) |
| `packages/tokens` | Colours, sizes and category icons shared by the website and the app |
| `docs` | Plans and sprint notes |

How to put the site on Vercel, step by step: `docs/deploy.md`.

## Architecture notes

- **i18n without a library.** All routes live under `app/[lang]`. `apps/web/src/proxy.ts` redirects `/` to the best locale. Translations are plain JSON in `apps/web/src/i18n/dictionaries`, and each dictionary is typed against the Azerbaijani one, so a missing key is a compile error.
- **Partial prerendering.** The page shell (header, titles, filters' labels) is prerendered at build time per language. Database-driven parts stream in at request time inside `<Suspense>`.
- **Sessions without a library.** Login creates a random token stored in an `httpOnly` cookie; the database keeps only its SHA-256 hash, so a leaked database cannot be used to log in. Logging out deletes the row. Passwords are hashed with bcrypt, and a wrong login returns the same message whether the account exists or not.
- **One service layer.** The rules for login, sign-up and passwords are in `apps/web/src/server/services`; the website's server actions and the mobile API (`/api/v1`, see `docs/api.md`) both call them. The app's token works only as a Bearer header and the website's only as a cookie.
- **Phone numbers are normalized** (`050 123 45 67`, `+994 50 123-45-67` → `+994501234567`) before saving and before login, so any common way of writing the number works.
- **Files in private storage.** Photos and CVs are sent straight to object storage (Vercel Blob in production, a local folder while developing), because Vercel refuses requests over 4.5 MB. The server checks what arrived and keeps its own cleaned copy. Setup, rules and moving old files: `docs/files.md`.
- **Private CVs.** CVs are served only by `/api/resumes/[id]` (and its twin in the mobile API), which checks the login on every request: the owner, admins, and employers the CV was sent to with an application. Everyone else gets 404. A replaced CV is a new record, so employers keep the version they received, until the application is withdrawn.
- **Notifications without email (for now).** Each application creates one notification row (unique per application, so a retried submit cannot notify twice), and so does withdrawing it, shown to the employer on the site. Email sending is one module, `apps/web/src/lib/mailer.ts`; until it is configured, notifications are stored with status `NOT_CONFIGURED`, and a mail failure never fails an application. A job seeker is emailed when they are accepted or rejected; the email does not say which, and as long as they have not seen the answer there is at most one a day, however often it changes. An employer is emailed when an admin approves or rejects their job.
- **Notifications in the app.** The same table holds what the mobile app lists for both sides: new and withdrawn applications, the employer's answers, offers and replies, archived, approved and rejected jobs. They are also pushed to phones through Expo once `EXPO_ACCESS_TOKEN` is set. A phone's push token belongs to one login and is deleted with it. Messages name the job, never a person. The website has no notification list; its pages mark what they show as read.
- **Listing periods and archiving.** A full-time or part-time job is listed for one calendar month from approval; a one-day job until its work starts (`apps/web/src/lib/job-expiry.ts`, Baku calendar). Listings hide a job and refuse applications from that moment; the page of a one-day job says that the work has started. A scheduled run, `GET /api/cron/archive-jobs` (needs `Authorization: Bearer $CRON_SECRET`), then marks it `ARCHIVED` and emails the employer once per archiving (`JobArchiveNotice`, retried up to 5 times). On Vercel, `apps/web/vercel.json` runs it daily at 00:00 UTC (04:00 Baku); elsewhere, call it from any scheduler, e.g. cron: `0 0 * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/cron/archive-jobs`.
- **Places and the map.** The centres of districts, towns and villages come from Wikidata (public domain, CC0 1.0; no credit needed) through `apps/web/scripts/import-wikidata-points.py`, which explains how they are checked. `apps/web/prisma/data/place-points.json` names the item of each point and lists the places without one; jobs there use the centre of their district. Where a job is on the map is decided by `pickJobPosition` (`apps/web/src/lib/geo.ts`): a private person's point is always rounded.
- **One search.** The website's list, the API's list and the map share their conditions (`apps/web/src/server/services/job-search.ts`), so they find the same jobs.
- **Times are Baku time.** One-day jobs are entered and shown in Azerbaijan time (UTC+4, no daylight saving), stored in UTC, and formatted with an explicit time zone so the server's or browser's zone never shifts them.
- **District-agnostic.** Categories and areas are configured in `apps/web/src/config/site.ts`, so the same code can serve another district.

### Data model

```mermaid
erDiagram
  User ||--o| Company : owns
  User ||--o{ Application : sends
  Company ||--o{ Job : posts
  Category ||--o{ Job : groups
  Location ||--o{ Job : "located in"
  Job ||--o{ Application : receives
```

## Getting started

Requirements: Node.js 22+, PostgreSQL.

```bash
npm install
cp apps/web/.env.example apps/web/.env   # set DATABASE_URL
createdb baito
npm run db:migrate            # create tables
npm run db:seed               # demo data
npm run dev                   # http://localhost:3000
```

### Demo accounts

On your computer, all demo accounts use the password `demo1234`; a test site gets its own (`docs/deploy.md`). The job seeker can also log in with the phone number `050 111 00 01`.

| Role | Email |
|---|---|
| Admin | admin@baito.test |
| Employer | market@baito.test |
| Employer | restoran@baito.test |
| Employer (private person) | private@baito.test |
| Job seeker | seeker@baito.test |

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm test` | Unit tests |
| `npm run test:integration` / `npm run test:e2e` | Tests that need a test database (`docs/testing.md`) |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run db:migrate` / `npm run db:seed` | Database migrations / demo data, while developing |
| `npm run db:deploy` / `npm run db:setup` | Migrations / categories and the first admin, for a site online (`docs/deploy.md`) |
