# Putting the site online

Two sites, each with its **own** Vercel project, database and file store. They never share anything.

| | Test site | Real site |
|---|---|---|
| Data | Demo data | Empty, then real |
| Search engines | Kept away | Allowed |
| Who can open it | People with access | Everyone |

Commands run from the root of the repository, after `npm install`. A new site needs three things from outside: a PostgreSQL database, a private Vercel Blob store (`docs/files.md`) and the settings below.

## Settings

Set them in the Vercel project → Settings → Environment Variables, for **Production**. A change works only after a new deployment.

| Variable | Test site | Real site |
|---|---|---|
| `DATABASE_URL` | The **pooled** address of its database | The same, of its own database |
| `APP_URL` | The site's `https://` address | `https://` and the domain |
| `CRON_SECRET` | Random, at least 16 letters and digits | Another one |
| `CURSOR_SECRET` | Random, at least 32 characters | Another one |
| `SITE_INDEXABLE` | Leave out | `1` |
| `RESEND_API_KEY`, `MAIL_FROM` | Leave out: no email is sent | From Resend, with the verified domain |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` | Optional | Optional |
| `EXPO_ACCESS_TOKEN` | Leave out | When the app is released |

`BLOB_STORE_ID` comes by itself when the store is connected. The remaining variables in `apps/web/.env.example` are not for Vercel. `openssl rand -hex 32` makes a random value.

Never put a real value in a file of this repository.

## The address for commands

Database providers give two addresses: **pooled** for the site, and **direct** for the commands below. To use the direct one without leaving it in the shell's history or in a file:

```bash
read -rs DATABASE_URL && export DATABASE_URL   # paste the direct address, press Enter; nothing is shown
# ... the commands ...
unset DATABASE_URL
```

## Test site

1. Create the database in Frankfurt.
2. In Vercel, import the repository. Root directory: `apps/web`. Keep the suggested build settings. The functions run in Frankfurt (`apps/web/vercel.json`).
3. Add the settings above and deploy. Pages with data show an error until step 6.
4. Settings → Deployment Protection → Vercel Authentication for **All Deployments**. Check in a private window that the site asks for a login.
5. Storage → create a **private** Blob store in Frankfurt and connect it to Production (`docs/files.md`).
6. With the direct address in `DATABASE_URL`, create the tables and add the demo data:

   ```bash
   npm run db:deploy
   read -rs DEMO_PASSWORD && export DEMO_PASSWORD   # a new password, at least 12 characters
   SEED_REMOTE_DB="host/database" npm run db:seed
   unset DEMO_PASSWORD DATABASE_URL
   ```

   **The seed deletes everything in the database.** So `SEED_REMOTE_DB` must be exactly the host and database it names when it refuses, and it stops when somebody has made an account of their own. To start again after that, empty the database first.
7. Deploy again, so that the site uses the store.
8. Give testers the link from the deployment's **Share** button, and the demo password separately. Try the link on one phone first.
9. Check: log in, send a photo and a CV of almost 5 MB, open the CV, and run both tasks from the project's Cron Jobs page.

## Real site

1. Fill in `apps/web/src/config/legal.ts` and the contact details in `apps/web/src/config/site.ts`.
2. Choose a Vercel plan that allows commercial use, and a database plan with backups. Restore a backup once, to know that it works.
3. Follow steps 1–3 and 5 of the test site with a new project, database and store. Leave out the demo data. Until step 7, keep the protection of step 4 on.
4. With the direct address in `DATABASE_URL`:

   ```bash
   npm run db:deploy
   ADMIN_EMAIL="you@example.com" npm run db:setup
   unset DATABASE_URL
   ```

   `db:setup` adds the categories and asks for the first admin's password. It deletes nothing and can be repeated.
5. Connect the domain, set `APP_URL` to it and verify the domain in Resend.
6. Deploy again. Repeat the checks of the test site, and one email.
7. Set protection back to its standard level, so that the domain is open to everyone. `curl -I https://<domain>/az` must not show `x-robots-tag`.

## Later versions

1. Tables first: when the new version has migrations, run `npm run db:deploy` with the direct address of that site's database, after a backup.
2. Then deploy. The build never changes a database.

Vercel can go back to an earlier deployment at once, but **that does not undo a migration**. So a migration must also work with the version before it: add first, and remove old columns in a later version.
