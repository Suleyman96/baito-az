# Testing

| Kind | Where | Command (from the root) | Needs |
|---|---|---|---|
| Unit | `apps/web/src/lib/__tests__` | `npm test` | Nothing |
| Integration: permissions, on a real database | `apps/web/tests/integration` | `npm run test:integration` | Test database |
| End-to-end: the built site in a browser | `apps/web/tests/e2e` | `npm run test:e2e` | Test database, Google Chrome |

## Test database

Create one once, and point `DATABASE_URL` in `apps/web/.env` to it while you test:

```bash
createdb baito_e2e
# apps/web/.env
DATABASE_URL="postgresql://USER@localhost:5432/baito_e2e?schema=public"
```

**The end-to-end tests delete everything in it** and load the demo data again. So both kinds refuse to start unless the database is on this computer and its name ends in `_e2e` or `_test`. They create the tables themselves.

No test talks to Google: its addresses are blocked, and the site is built without a Google Maps key. The job map has its own command, `npm run test:e2e:map`: it builds the site with a made-up key and runs the `*.map.spec.ts` files, where `fake-google-maps.js` stands in for Google's script. That checks our side of the map only: after a change to `src/lib/map/google-canvas.ts`, look at `/map` with a real key too.

No email or push message is sent: the tests always run with an empty `RESEND_API_KEY` and `EXPO_ACCESS_TOKEN`. Uploaded files go to a temporary folder of this computer, never to a real store.

## End-to-end tests

`npm run test:e2e` builds the site, starts it on port 3984 and runs the tests at a desktop size and a phone size (390 px). Files named `*.desktop.spec.ts` or `*.phone.spec.ts` run at one size only.

In `apps/web`, after a build:

```bash
npx playwright test                      # again, without building
npx playwright test apply --headed       # one file, watching the browser
npx playwright show-report               # the last report, with a recording of each failure
```

App changes only show after a new build.

## Writing tests

- Find elements by role and label, with texts from `src/i18n/dictionaries`, never by CSS class. How to open the account menu is only in `openAccountMenu` (`tests/e2e/helpers.ts`).
- Tests run at the same time. Make your own user or job with a random name, and do not count things other tests add to.
- A test that shows a real bug stays in, marked `test.fail()` with the reason, until the bug is fixed.

## Forms on a slow connection

A form can be sent before the page's scripts have loaded. `early-forms.spec.ts` holds the scripts back to test this. New forms work the same way when they use `useFormAction` (a form with an answer) or `ActionForm` (without one) from `src/components/forms`. Do not give a server action to `<form>` or `useActionState` directly: unless it redirects, such an early form ends in a blank page ([Next.js issue](https://github.com/vercel/next.js/issues/99756)).

A form that is itself the `fallback` of a `<Suspense>`, like the heart of a job, must not have an action with `.bind(...)`: put the values in hidden fields. React sends such a form too late, and the browser then throws "Cannot read properties of null (reading 'parentNode')" now and then ([React issue](https://github.com/react/react/issues/35056)). `streaming.desktop.spec.ts` checks this.

## CI

`.github/workflows/ci.yml` runs three jobs side by side: the checks without a database, the integration tests and the end-to-end tests. When an end-to-end test fails, the report is attached to the run as `playwright-report`.
