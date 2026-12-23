# Sprint 1: kickoff notes

**Date:** 24 December 2026
**Present:** Suleyman (product owner), with each role's area checked in the code

## Summary

The website works and its code is healthy, but it does not appear to be live yet. The redesign direction is Concept E. The mobile app has not started, and it cannot start properly until the website has an API.

## Checks run today on `main`

| Check | Result |
|---|---|
| Unit tests | 135 of 135 pass |
| Lint, type check, production build | Pass |
| Security scan (`npm audit`, production packages) | 7 alerts: 1 critical, 4 high, 2 moderate |
| https://baito.az | Does not open (the address was not found) |

Not checked: the site running with a real database, GitHub's own CI results, and hosting settings.

## Status by role

**Product**
- Done: job posting with admin approval, search and filters, applications with CV, job offers, worker directory, reviews, company pages, admin panel, email, password reset, job expiry, legal pages.
- Missing: saved jobs. The new design shows them, but the database has nothing for them.
- `README.md` still lists finished features as "planned".

**Design**
- Four concepts (A to D) are finished on the design canvas.
- Concept E combines A and C, on mobile and desktop. Its employer screens are not designed yet.
- The site has Azerbaijani, English, Japanese and Russian, plus dark mode. The concepts are light mode only.

**Architecture and backend**
- 29 pages, but only 4 API routes. Login, applying, posting and profile are server actions, which a mobile app should not rely on. An API is needed.
- Login uses browser cookies. The mobile app needs a token-based login.
- Images and CVs are stored in the database. That is fine for now, but it will grow.

**Map**
- Google Maps is already in the code, and a company can save its location.
- Jobs have only a town or village, with no map point. "Jobs near me" needs a location for each job.
- The site's `Permissions-Policy` header blocks browser location, so "near me" on the web needs that changed.

**Mobile**
- Not started. Blocked by the API and the project structure.

**QA**
- The 20 test files cover logic only. No test clicks through the site, for example sign up, post a job, apply.

**DevOps**
- CI is set up to run lint, type check, tests and build on each pull request.
- A daily job for archiving is configured for Vercel. No live deployment was found.

## Risks

1. **Security updates.** Next.js 16.4.3 has several moderate alerts, and 16.4.6 is outside the affected range. The critical alert is in `cross-spawn` and affects Windows only. The high alerts come through Prisma's tooling or `cross-spawn`.
2. **Uploads may fail on Vercel.** By default Vercel limits a request to 4.5 MB. The site allows CVs up to 5 MB and up to 5 images of 3 MB each. Images are shrunk first, so large CVs are the likelier failure.
3. **Unmerged work.** `feature/form-validation` changes 49 files (validation on every form, pay with decimals). The longer it waits, the harder it is to merge, especially once the redesign starts. `feature/rename-to-baito` is small (11 files).

## Decisions (Suleyman, 24 December 2026)

1. Concept E is approved as the design direction.
2. The team is approved: architect, backend, designer, web, 2 mobile, QA, code reviewer, DevOps, with 3 or 4 working at once.
3. `feature/form-validation` and `feature/rename-to-baito` are reviewed, then merged before the redesign.
4. The new version is built first, then launched. The current site is not launched.

## Sprint 1

**Goal:** a safe base and an approved plan. No redesign code yet.

| # | Task | Role | Depends on |
|---|---|---|---|
| 1 | Install the security updates | DevOps | None |
| 2 | Review the two unmerged branches | Code reviewer | None |
| 3 | Write the web, mobile and API plan | Architect | None |
| 4 | Design E's employer screens, dark mode and shared colours | Designer | None |
| 5 | Add click-through tests: sign up, post a job, apply | QA | Task 2 |
| 6 | Fix the upload limit | Backend | None |
| 7 | Update `README.md` | PM | None |

**Finished when:** tasks 1, 2, 5, 6 and 7 are merged, and Suleyman has approved the plan and the designs.

**Next sprint:** the API, the shared design basics and the mobile app setup.
