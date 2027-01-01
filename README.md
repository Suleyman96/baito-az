# Baito

A job board for the regions of Azerbaijan. It connects people who look for full-time, part-time or one-day work with local employers: shops, restaurants, farms, schools and private persons.

It is a website, an API and a mobile app in one repository. The website is live at [baito.work](https://baito.work) since 25 December 2026; the app is not in the stores yet. Baito is a non-commercial project.

> **日本語の概要:** アゼルバイジャンの地方向けの求人サイトです。地元の求職者と雇用主をつなぎ、正社員・アルバイト・単発の仕事を検索・掲載できます。ウェブサイトとモバイルアプリがあり、アゼルバイジャン語・英語・日本語・ロシア語の4言語に対応しています。

## Why

In small districts, job openings are usually shared in Facebook groups and WhatsApp chats. They get lost quickly, can't be searched, and don't reach people outside those groups. Baito collects them in one place that is searchable, filterable and works well on a phone.

## What it does

**For everyone, without an account**

- Search jobs by word, type, category, pay, district and village, in a list or on a map. The filters are in the address, so a search can be shared as a link
- Company pages, and a directory of job seekers who chose to be listed
- Azerbaijani, English, Japanese and Russian; light and dark; made for phones first

**For job seekers**

- Apply with a CV and a message, follow the answer, withdraw
- Save jobs, make a work profile with photos of past work, and answer offers from employers
- See current and past work in one place

**For employers**

- Post full-time, part-time and **one-day jobs** (date, start time, hours, number of workers, pay for the whole job or per hour)
- Choose how to be reached: by phone, by WhatsApp or only through the site
- Review applications, send offers to job seekers, and edit, close, reactivate or copy a job
- Find workers in a list or on a map, and see current and past workers

**For both sides**

- Messages after an application or an offer is accepted
- News on the site, and by email for the most important ones
- The site can be put on a phone's home screen

**Trust and safety**

- An admin approves every new or edited job, handles reports and can block accounts
- After the work, the employer and the workers review each other: as soon as a one-day job is over, a week after hiring for other jobs, or when the employer marks the job as completed
- A code over WhatsApp confirms a phone number or sets a new password (`docs/whatsapp.md`)
- A private person's address is shown only to the person they accepted, and their place on the map is always rounded

**Mobile app** (iOS and Android, for job seekers): search, map, applying, saved jobs, offers, reviews, notifications and the profile. Details: `apps/mobile/README.md`.

**Next:** putting the app into the stores (`docs/architecture-plan.md`).

## Tech stack

| Area | Choice |
|---|---|
| Website and API | Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4 |
| Mobile app | Expo SDK 58, React Native, Expo Router, TanStack Query |
| Database | PostgreSQL, Prisma 7 |
| Validation | Zod, with rules shared by the website, the API and the app |
| Files | Vercel Blob, private |
| Tests | Vitest, Playwright, Jest (`docs/testing.md`) |
| CI | GitHub Actions: lint, types, unit, integration and end-to-end tests, build |
| Hosting | Vercel and Neon, in Frankfurt |

## Repository

npm workspaces. Run every command from the root.

| Folder | What it is |
|---|---|
| `apps/web` | The website and the API, with the database schema and migrations |
| `apps/mobile` | The mobile app |
| `packages/contracts` | The API's request and response types, error codes, examples and shared validation rules |
| `packages/tokens` | Colours, sizes and category icons shared by the website and the app |
| `docs` | [API](docs/api.md), [files](docs/files.md), [maps](docs/maps.md), [tests](docs/testing.md), [putting the site online, backups](docs/deploy.md), [plan](docs/architecture-plan.md) |

## Architecture notes

- **One service layer.** The business rules are in `apps/web/src/server/services`. The website's server actions and the API (`/api/v1`) both call them. The app logs in with a Bearer token, the website with an `httpOnly` cookie, and neither works in the other's place.
- **Sessions without a library.** A login is a random token; the database keeps only its SHA-256 hash, so a leaked database cannot be used to log in. Blocking an account or changing its password ends its other sessions.
- **Partial prerendering.** The frame of each page is built in advance for each language. The parts that need the database are streamed in when the page is opened.
- **Translations without a library.** Plain JSON files, typed against the Azerbaijani one, so a missing text is a compile error.
- **Private files.** The browser sends photos and CVs straight to storage, and the server then checks the real content and draws pictures anew without their hidden data. A CV is served only after a permission check on every request; everyone else gets 404.
- **Deleting is reliable.** Database triggers write down every file that has to go, and a daily task retries what failed.
- **Jobs end by themselves.** A full-time or part-time job is listed for a month, a one-day job until its work starts. Lists hide it at that moment; a daily task archives it and emails the employer. Times are always Baku time.
- **Honest map points.** Village centres come from Wikidata and are marked "≈". Distances to a visitor use a position rounded to about 100 m, which is never stored.
- **Works before the scripts load.** Forms can be sent on a slow connection while the page is still loading, and tests check this.

## Data model

```mermaid
erDiagram
  User ||--o| Company : owns
  User ||--o{ Application : sends
  User ||--o| WorkerProfile : "work profile"
  User ||--o{ JobOffer : "sends, receives"
  User ||--o{ Review : "writes, receives"
  Company ||--o{ Job : posts
  Category ||--o{ Job : groups
  District ||--o{ Location : contains
  Location ||--o{ Job : "located in"
  Job ||--o{ Application : receives
  Job ||--o{ Review : "reviewed after"
```

## Getting started

Requirements: Node.js 22+, PostgreSQL.

```bash
npm install
cp apps/web/.env.example apps/web/.env   # then set DATABASE_URL in it
createdb baito
npm run db:migrate            # create tables
npm run db:seed               # demo data
npm run dev                   # http://localhost:3000
```

Email and push messages stay off until their keys are set (`apps/web/.env.example`). To start the app, see `apps/mobile/README.md`.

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
| `npm test` | Unit tests of the website, the app and the packages |
| `npm run test:integration` / `npm run test:e2e` | Tests that need a test database (`docs/testing.md`) |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run db:migrate` / `npm run db:seed` | Database migrations / demo data, while developing |
| `npm run db:deploy` / `npm run db:setup` | Migrations / categories and the first admin, for a site online (`docs/deploy.md`) |
| `npm run db:backup` / `npm run db:restore` | Save the real site's database / put a backup into an empty one (`docs/deploy.md`) |
